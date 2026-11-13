# Plan: normalización de datos personales y del módulo de clínica

Complemento de `plan-modulo-clinica.md`. Este documento define **cómo deben modelarse
las personas y las entidades** antes de construir las fases nuevas, para no arrastrar
un esquema mal normalizado a cinco migraciones más.

---

## Estado actual (verificado en el código y en la base)

### Lo que ya está bien

`user_profiles` ya separa nombres y apellidos:

```ts
givenNames: varchar("given_names", { length: 120 }).notNull(),
surnames:   varchar("surnames",   { length: 120 }).notNull(),
```

Buen punto de partida. `clinics` también tiene campos separados para dirección
(`address`, `district`, `city`) y `legalName`/`ruc` aparte del nombre comercial.

### Lo que está mal

**1. `clinic_members.displayName` — un solo campo para todo**

Datos reales en la base:

```
Dra. Camila Rojas
Luis Torres (recepción)
```

Ese campo mezcla: tratamiento (`Dra.`), nombres, apellidos y cargo. No se puede
ordenar por apellido, buscar por apellido, ni generar un membrete sin parsear texto.
Es exactamente el antipatrón que quieres corregir.

**2. `pets.owner_id` obligatorio**

Impide registrar un paciente cuyo tutor no tiene cuenta (ver plan del módulo, Fase 1).
Un `owner_id` que apunta a `null` es la única forma de representar "tutor conocido
solo por la clínica".

**3. Datos de contacto sin estructura**

`phone` es un `varchar(30)` libre. No se puede validar, ni distinguir fijo de celular,
ni guardar el código de país. En Perú eso importa: `987654321` vs `+51987654321` vs
`01-4567890` son tres formatos del mismo concepto y hoy todos caben sin control.

**4. `clinics` mezcla identidad comercial y legal sin orden**

Tiene `name`, `legalName` y `ruc` sueltos. Funciona, pero un RUC peruano tiene
estructura (11 dígitos: 2 tipo + 8 DNI + 1 dígito verificador) y hoy no se valida.

**5. No hay distinción entre persona natural y jurídica**

Una clínica puede ser de una persona con RUC de persona natural o de una empresa.
Hoy no hay forma de saberlo y no hace falta resolverlo, pero conviene dejarlo previsto.

### Lo que NO vamos a normalizar (y por qué)

**Direcciones en tablas hijas.** La normalización a `addresses` + `address_components`
es correcta en teoria y catastrófica en la práctica para un proyecto de este tamaño.
PostgreSQL no tiene un tipo dirección, y cada país cambia el modelo. Se queda plano,
con `address` + `district` + `city` + `region`, que es lo que ya tienes.

**Teléfonos con tabla `phone_numbers`.** Mismo caso. Se resuelve con columnas
`phone_country_code` + `phone_national` + `phone_kind`, no con una tabla aparte.

Regla que aplico: **normalizo cuando el dato se consulta o se ordena por partes.
No normalizo cuando solo se muestra entero.**

---

## Cambios propuestos

### Cambio 1 — Personas: nombres y apellidos separados

**Nueva entidad `people`**, la fuente única de identidad de toda persona física
del sistema (tutores, veterinarios, recepcionistas):

```
people
  id                    uuid pk
  given_names           varchar(120) not null     -- "Camila Alejandra"
  paternal_surname      varchar(60)               -- "Rojas"
  maternal_surname      varchar(60)               -- "Pérez"
  full_name_normalized  varchar(240) not null     -- generado, para búsqueda
  doc_type              varchar(12)               -- dni|ce|pasaporte|ruc
  doc_number            varchar(16)
  birth_date            date
  created_at, updated_at
```

Convención peruana: **dos apellidos** (paterno + materno). Ambos opcionales para
extranjeros, pero `given_names` y al menos un apellido son obligatorios **cuando la
persona se crea desde la clínica**, porque en una ficha de paciente el nombre completo
es obligatorio.

`full_name_normalized` es una columna generada (`GENERATED ALWAYS AS`) que concatena y
normaliza a minúsculas sin acentos. Sirve para buscar "rojas" y encontrar "Rojas".
Es la solución correcta frente a buscar con `ILIKE '%...%'` sobre tres columnas.

Índices:
- `unique (doc_type, doc_number)` parcial, `where doc_number is not null`
- `index on full_name_normalized` con `gin_trgm_ops` para búsqueda por fragmento

**Uso en el resto del esquema:**

| Tabla | Antes | Después |
|---|---|---|
| `clinic_members` | `display_name` | `person_id` → `people` + `title` (`Dra.`, `Dr.`) + `role` |
| `clinic_owners` (nueva) | — | `person_id` → `people` |
| `user_profiles` | `givenNames`, `surnames` | `person_id` → `people` |

Esto unifica: un veterinario que además es tutor tiene **una sola fila en `people`**,
no dos nombres que se desincronizan.

> Migración de `user_profiles`: mantiene `userId` como PK, pero gana `person_id`.
> Se conservan `givenNames`/`surnames` como columnas legacy durante una migración,
> luego se eliminan en un segundo paso cuando el código ya no las lea.

### Cambio 2 — Tratamiento y cargo, campos distintos

```
clinic_members
  title       varchar(12)   -- "Dra.", "Dr.", "Lic."  (opcional)
  role        varchar(16)   not null   -- owner|vet|assistant|reception
  person_id   uuid not null references people
```

El cargo va en `role`, nunca dentro del nombre. `"Luis Torres (recepción)"` pasa a ser:

```
given_names: "Luis"  paternal_surname: "Torres"  role: "reception"
```

El nombre para mostrar se **compone en la aplicación**, no se guarda:

```ts
const displayName = [title, givenNames, paternalSurname, maternalSurname]
  .filter(Boolean).join(" ");
```

Así "Dra. Camila Rojas Pérez" se arma correctamente y se puede reordenar como
"Rojas Pérez, Camila" en un listado alfabético sin tocar datos.

### Cambio 3 — Teléfonos estructurados

```
clinic_owners / clinics / people
  phone_country_code  varchar(4)    -- "51"
  phone_national      varchar(15)   -- "987654321"
  phone_kind          varchar(10)   -- mobile|landline|whatsapp
```

Reglas de validación (Perú):
- Celular: 9 dígitos, empieza en `9`
- Fijo: 7 dígitos con código de área (1–2 dígitos), ej. `1` Lima
- Normalización al guardar: solo dígitos, sin espacios ni guiones
- `CHECK` en base: `phone_national ~ '^[0-9]{6,15}$'`

Se guarda el país aparte porque una clínica puede atender extranjeros.

### Cambio 4 — `pets.owner_id` nullable + tutor de clínica

```
pets
  owner_id            text null          -- antes notNull
  clinic_owner_id     uuid null references clinic_owners

clinic_owners
  id, clinic_id, person_id, linked_user_id (null),
  phone_country_code, phone_national, phone_kind,
  email, address, district, city, notes, created_at
```

Regla de integridad (CHECK): **o hay `owner_id` o hay `clinic_owner_id`, nunca ambos
vacíos**. Si el tutor se registra en VetBarrio, se rellena `linked_user_id` y las
mascotas pasan a verse en su pasaporte, sin mover datos entre tablas.

### Cambio 5 — Validación de RUC y documento

En `clinics`, RUC con `CHECK` de formato (`^[0-9]{11}$`) y validación del dígito
verificador en la capa de aplicación (el algoritmo módulo 11 de SUNAT).

En `people`, validación de DNI (8 dígitos) y carné de extranjería (9–12 alfanuméricos).

---

## Orden de ejecución

| Paso | Contenido | Riesgo |
|---|---|---|
| 1 | Tabla `people` + migración de `user_profiles` | Bajo |
| 2 | `clinic_members` → `person_id` + `title`; migrar datos actuales | Medio |
| 3 | Teléfonos estructurados en `clinics` | Bajo |
| 4 | `pets.owner_id` nullable + `clinic_owners` | Alto (toca pasaporte) |
| 5 | Validaciones de documento y RUC | Bajo |

Los pasos 1–3 se hacen **antes** de la Fase 1 del módulo de clínica, porque
`clinic_owners` nace ya apuntando a `people`.

---

## Migración de datos existentes

Datos reales que hay que convertir:

```
clinic_members.display_name:
  "Dra. Camila Rojas"        → title "Dra.", given "Camila", paternal "Rojas"
  "Luis Torres (recepción)"  → given "Luis", paternal "Torres", role reception
```

El parseo de "Dra. Camila Rojas" es ambiguo en general (¿es "Camila Rojas" nombres y
sin apellido, o "Camila" nombre y "Rojas" apellido?). Para no adivinar:

- La migración SQL crea una fila en `people` con **el nombre completo en `given_names`**
  y apellidos vacíos, marcados con `needs_review = true`.
- Un script posterior o una pantalla de ajustes permite corregirlos.
- Los datos del seed demo sí se escriben ya normalizados, para que la feria muestre
  el modelo correcto.

Añado a `people`:
```
needs_review  boolean not null default false
```

Así la migración nunca inventa apellidos que no conoce. Es más honesto que un parser
de nombres que se equivoca en silencio.

---

## Impacto en el código

| Área | Archivos afectados |
|---|---|
| Schema Drizzle | `src/db/schema/index.ts` |
| Validaciones | `src/lib/validation/profile.ts`, `clinic.ts` |
| Auth / perfil | `src/lib/auth/*`, páginas de perfil |
| Miembros de clínica | `clinic-members.tsx`, `clinic-settings.tsx`, API `members/*` |
| Cabecera de clínica | `clinic-header.tsx` (usa `displayName`) |
| Seeds | `src/db/seeds/demo-clinic.sql` |
| Tests | `profile.test.ts`, `clinic.test.ts` |

---

## Criterio de aceptación

1. `people` es la única fuente de identidad de personas físicas.
2. Ningún nombre completo se guarda en una sola columna.
3. Los apellidos se pueden ordenar y buscar por separado.
4. El teléfono se puede validar por país y tipo.
5. Un paciente puede existir sin que su tutor tenga cuenta.
6. Ninguna migración adivina un apellido: los casos ambiguos quedan en `needs_review`.
7. Todos los tests actuales siguen pasando después de cada paso.

---

## Preguntas abiertas

1. **¿Segundo apellido obligatorio?** En Perú sí lo es para documentos, pero forzarlo
   rompe con tutores extranjeros. Propongo: obligatorio solo el paterno.
2. **¿`people` reemplaza a `user_profiles` o convive?** Propongo que `user_profiles`
   sea una tabla puente `userId → personId` con datos propios del perfil (avatar,
   preferencias) y que los nombres vivan solo en `people`.
3. **¿Los datos demo se reescriben normalizados?** Sí, es lo que verá el jurado.
