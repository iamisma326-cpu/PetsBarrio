# Pendientes

Estado al cerrar la sesión del commit base `7b77e70`.

## Cerrado (no reabrir)

### Punto 2 — Inmutabilidad de la historia clínica: descartado

Se evaluó blindar `clinical_entries` contra edición (advertencia "no se puede editar hasta reabrirla", estilo VetSaaS). **No aplica: ya es inmutable por diseño.**

Evidencia medida:

```
UPDATE clinical_entries     → 0
UPDATE clinical_plan_lines  → 0
UPDATE prescriptions        → 0
DELETE clinical_entries     → 0
```

La UI de clínica solo hace `POST`; no existe `PATCH` ni `PUT` sobre entradas clínicas. VetSaaS necesita ese aviso porque su UI sí permite editar y luego bloquea. Aquí no hay edición que bloquear, así que un aviso sería ruido.

Se borraron la migración, el módulo y los campos de esquema asociados. No quedó nada en la base de datos.

**No reabrir** salvo que en el futuro se agregue edición de entradas — en ese caso el invariante a proteger es este mismo.

### Punto 3 — Grooming / hotel con avisos por WhatsApp: hecho

`/clinica/[id]/operaciones`

| Antes | Ahora |
| --- | --- |
| Sin teléfono del tutor | `ownerPhone` en la misma consulta |
| Nombre con `await` por fila (N+1: 200 estancias = 200 viajes) | Un solo join |
| Sin avisos | 4 mensajes: confirmar, empezó, listo, cancelado |
| — | Mensaje distinto para grooming y hotel |

Verificado en navegador con datos reales:

- `wa.me/51934707514?text=Hola, confirmamos el grooming de Rocky...`
- `wa.me/51934707514?text=Hola, Rocky ya está en proceso de grooming...`

Si la ficha no tiene teléfono, avisa en vez de abrir un WhatsApp vacío.

### Punto 1 — Módulo de propietarios: hecho (con bug corregido)

Bug real encontrado por el camino: `GET /owners` tenía su propia consulta y **no devolvía mascotas**, así que el módulo nuevo habría crasheado con `owner.pets undefined`. Ahora ambos usan `listOwners`, de modo que el buscador de la ficha y el módulo no divergen.

Checks de la sesión: `tsc` limpio · `eslint` limpio · `vitest` 648/648 · navegador sin errores JS · capturas revisadas.

---

## Pendientes

### P1 — Calendario de grooming y hotel (el hueco más visible)

**Problema.** Grooming y hotel ya avisan por WhatsApp, pero no tienen calendario. Las estancias se listan por fecha de entrada, sin vista de semana y sin detección de choques de horario. Frente a VetSaaS (`/servicios/grooming`) es la diferencia que más se nota: el recepcionista no puede responder "¿tengo cupo el sábado a las 10?" sin leer la lista completa.

**Alcance propuesto.**

- Vista de semana (o de día) sobre las estancias existentes, agrupadas por fecha de entrada y hora.
- Detección de choques: dos estancias de grooming que se solapan en el mismo turno, o un hotel sin jaula libre en ese rango.
- Reusar las 4 acciones de aviso ya implementadas; el calendario solo cambia cómo se elige la estancia.

**Preguntas abiertas antes de empezar.**

- ¿La clínica tiene turnos fijos (mañana/tarde) o agenda por hora?
- ¿El hotel se limita por número de jaulas? ¿Dónde vive ese cupo: constante, config o tabla?
- ¿Un choque es un bloqueo o solo una advertencia al guardar?

**Qué NO hacer.**

- No filtrar choques en el cliente: la lista ya se corta por rango de fechas y un chequeo en memoria ignoraría lo que quedó fuera.
- No duplicar la consulta de estancias para el calendario; extender la existente para que lista y calendario no diverjan (lección del bug de `GET /owners`).

### P2 — Fusionar tutores duplicados

**Problema.** El módulo de propietarios permite buscar y editar, pero no fusionar. Un mismo tutor capturado dos veces (teléfono escrito distinto, o alta repetida en recepción) queda como dos fichas con mascotas y boletas separadas, y ninguna de las dos muestra el historial completo.

**Alcance propuesto.**

- Acción "Fusionar con…" en la ficha del tutor: elegir la ficha destino y moverle mascotas, entradas clínicas, boletas y enlaces compartidos.
- La ficha origen se marca como fusionada (o se archiva), nunca se borra: sus IDs pueden estar referenciados desde enlaces ya enviados por WhatsApp.
- Confirmación explícita con el conteo de lo que se va a mover.

**Riesgos a resolver primero.**

- Colisiones: ambos tutores con una mascota del mismo nombre no es conflicto; ambos con el mismo documento/teléfono sí es señal de duplicado real y sirve para el matching.
- Auditoría: quién fusionó qué y cuándo.
- Deshacer: al menos dejar registro de la fusión para poder revertir a mano.

### P3 — Deuda menor observada

- El buscador de la ficha y el módulo de propietarios ya comparten `listOwners`; conviene un test que fije que `listOwners` siempre devuelve `pets`, para que el bug de `owner.pets undefined` no vuelva.

---

## Siguiente paso sugerido

**P1 (calendario de grooming/hotel)** antes que P2: es el hueco visible para el usuario final y no toca datos. P2 es más delicado (mueve datos entre fichas) y conviene hacerlo con la auditoría y el "deshacer" resueltos primero.

Antes de arrancar P1 hace falta responder las tres preguntas abiertas de esa sección — sobre todo si el hotel se limita por jaulas, porque de eso depende la forma del esquema.

---

## Actualización — pendientes ejecutados

### P1 — Calendario de grooming y hotel: hecho

**Respuestas del usuario:** agenda por hora, en dos turnos (mañana 08–13, tarde 15–19); el hotel se limita por jaulas y **la propia clínica configura cuántas tiene**; un choque es **advertencia, no bloqueo**.

**Qué se implementó.**

| Pieza | Dónde |
| --- | --- |
| Cupo de jaulas configurable por clínica | `clinics.hotel_cages` (migración `0033`) + campo en Ajustes |
| Turnos por hora | `TURNOS`, `horasDelDia`, `turnoDeHora` |
| Semana lunes–domingo | `semanaDe` |
| Choques de grooming | `choquesGrooming` |
| Pico de ocupación y cupo de hotel | `picoHotel`, `hotelPasadoDeCupo`, `jaulasLibres` |
| Vista de semana | `src/components/clinic/stay-calendar.tsx` |

**Decisiones que respetan las preguntas abiertas del documento:**

- **Los choques se calculan en el servidor**, en `listStays`, sobre el mismo rango que la lista. Se devuelven por estancia en `overlaps`. No se filtran en el cliente: eso era justo lo que el documento prohibía, porque la lista se recorta.
- **No se duplicó la consulta.** `listStays` sigue siendo una sola; el calendario y la lista leen lo mismo, así que no pueden divergir (lección del bug de `GET /owners`).
- **Un choque no bloquea.** Se avisa en la estancia y en el calendario, pero se deja guardar: en mostrador es peor perder la reserva que anotar dos servicios solapados.
- **`hotel_cages = 0` significa "sin configurar"** y no genera avisos: una clínica que no dijo cuántas jaulas tiene no debe ver errores inventados.
- **El cupo se cuenta por pico, no por entradas.** Dos perros que entran días distintos y coinciden ocupan dos jaulas; comparar altas sueltas diría que sobra sitio cuando no lo hay.

### P3 — Test de regresión de `listOwners`: hecho

`agruparMascotasPorTutor` y `ownerPhoneE164` se movieron a `owners-shape.ts` (sin `server-only`) y se prueban en `owners.test.ts`. Lo que fija el test es que todo tutor tenga entrada en el mapa, para que `pets` nunca sea `undefined`.

**Por qué se movió:** `owners.ts` importa `server-only`, que Vitest no resuelve. Ningún test del repo importaba un módulo con esa línea hasta ahora. Un alias en `vitest.config` habría funcionado pero podría ocultar un import real del cliente, así que se separó el cálculo del acceso a datos.

### P2 — Fusionar tutores duplicados: no hecho

Se dejó para una sesión propia, como recomendaba el documento. Sigue necesitando auditoría y "deshacer" antes de tocar datos:

- `clinic_owners` tiene `uniqueIndex` en `(clinicId, phoneNational)`: mover mascotas puede chocar con él si ambas fichas tienen el mismo teléfono.
- Hay que decidir qué pasa con `appointments`, `clinic_patients` e `invoices`, que referencian `clinicOwnerId`.
- No hay tabla de auditoría en el proyecto ni precedente de "archivar" fichas.

### Checks de esta sesión

`tsc --noEmit` limpio · `eslint` limpio · `vitest` 673/673 (antes 648) · `next build` completo.

**No verificado:** el calendario no se abrió en navegador con datos reales, y la migración `0033` no se aplicó a ninguna base.

---

# Puerta comercial del SaaS y panel de administración

**Fecha:** sesión posterior a P1/P3.

El problema era de negocio antes que de código: `POST /api/clinics` solo pedía estar logueado, así que cualquiera con un correo abría una clínica completa y la usaba gratis para siempre. No existía `plan`, `status` ni pago en ninguna parte.

## Lo que se hizo

### 1. Estado comercial de la clínica

Migración `0034_saas_gate_and_admins.sql`:

- `clinics.status` (`pending | active | suspended`, default **`active`**).
- `clinics.plan`, `clinics.approved_at`.
- CHECK `clinics_status_valid` e índice `(status, created_at)`.

**Por qué el default es `active` y no `pending`:** las filas que ya existían (la demo) no debían quedar bloqueadas al aplicar la migración. Son las altas nuevas las que nacen en `pending`.

### 2. El alta de clínicas está cerrada

`POST /api/clinics` ahora exige ser administrador de plataforma y devuelve 403 al resto, con un mensaje que remite a `/para-clinicas`. Una clínica creada por esa vía nace `active`: la aprobación ya ocurrió al decidir crearla.

### 3. El corte vive en un solo sitio

`getClinicAccess` devuelve `null` cuando la clínica no está `active`, salvo que se pida `permitirInactiva`. **No** se puso el guard en cada página porque hay más de cuarenta llamadas y basta olvidar una para dejar la puerta abierta. `listUserClinics` filtra las inactivas para que el selector no lleve a una pantalla bloqueada.

La pantalla de aviso (`ClinicStatusGate`) es la única que pide `permitirInactiva`, porque es justo la que tiene que mostrarse.

### 4. Administradores pre-autorizados por email

Tabla `platform_admins` con `email` (único, en minúsculas), `claimed_user_id` y `claimed_at`. Se guarda el email y no el `user_id` **porque hay que poder autorizar a alguien que todavía no se registró**, que es el caso de los dos administradores iniciales.

`PUT /api/profile` llama a `reclamarAdminSiCorresponde`: cuando esa persona guarde su perfil por primera vez, se marca `user_profiles.is_platform_admin`. Los correos se insertaron en la migración:

- `iamisma326@gmail.com`
- `carlos.campose@istpargentina.edu.pe`

**La autorización se resuelve contra la tabla en cada petición**, no contra un flag del token: así revocar acceso es borrar una fila y surte efecto de inmediato.

### 5. Bandeja de solicitudes

Tabla `clinic_requests` con los datos de contacto, `status` (`nueva | aprobada | rechazada`), la clínica creada al aprobar y quién revisó.

`POST /api/clinic-requests` es el único endpoint público de escritura, así que se protege sin captcha: campo trampa `website` y tope de 3 por minuto por IP.

**El campo trampa se acepta en Zod y se filtra después**, devolviendo el mismo 201 que un envío real. Al principio lo rechazaba con 400, lo que le decía al bot que lo habían detectado.

### 6. Números de WhatsApp y precios

- `WHATSAPP_COMERCIAL = 51917752584` en `src/lib/platform/whatsapp.ts`, una sola constante.
- El formulario de la landing **no enviaba nada**: solo hacía `setSent(true)`. Ahora abre WhatsApp con el mensaje ya escrito.
- Precios en `PLANES` (`src/lib/platform/admin.ts`) para que la landing y el panel no puedan mostrar cifras distintas.

| Plan | Mensual | Anual | Límite |
|---|---|---|---|
| Consultorio | S/ 89 | S/ 890 | 300 mascotas · 1 usuario |
| Clínica (destacado) | S/ 169 | S/ 1,690 | Ilimitadas · 6 usuarios |
| Red | S/ 299 | S/ 2,990 | Ilimitadas · usuarios ilimitados |

El anual es 10× el mensual (2 meses de regalo), igual que VetFac y muvets. Un test lo fija, así que cambiar un precio sin el otro rompe la suite.

### 7. Panel de administración

`/admin` (resumen con KPIs, ingreso anual contratado y distribución por plan), `/admin/solicitudes` (aprobar/rechazar, con plan y slug elegibles) y `/admin/clinicas` (suspender/reactivar, cambiar plan). El layout redirige a `/` si la sesión no es de un administrador, en vez de dar 404: un 404 haría pensar que la ruta no existe.

## Verificado con la base real

- Migración `0034` aplicada a Neon (`psql` directo; el journal de Drizzle sigue desincronizado).
- Los 2 correos están en `platform_admins` y sin reclamar todavía.
- `esAdminDePlataforma` contra los emails reales de la tabla: acepta los dos, rechaza `vet@demo.vetbarrio.pe`, `tutor@demo.vetbarrio.pe`, y **rechaza `iamisma326@gmail.com.evil.io`** (el error clásico de comparar con `includes`).
- `POST /api/clinic-requests` → 201; email inválido → 400; honeypot → 201 **sin guardar fila**; 3 seguidas → 429.
- CHECK de estado: `UPDATE` a `pending` pasa, a `inventado` falla.
- Guard por SQL en los 3 estados: `active` opera, `pending` y `suspended` no, y al restaurar vuelve a operar.
- `/para-clinicas` responde 200 sin sesión; `/admin` redirige a login; la landing muestra la sección "Para clínicas".

## Lo que no se verificó

- **El flujo de aprobación no se ejecutó de punta a punta** porque hace falta una sesión real de Neon Auth con uno de los dos correos, y esas cuentas todavía no existen. La lógica está escrita y compila, pero nadie ha pulsado "Aprobar".
- El panel no se miró en navegador: no hay capturas ni comprobación visual.
- Los correos de aviso al administrador no se implementaron (no hay servicio de correo configurado).

## Siguiente paso sugerido

Registrarse con `iamisma326@gmail.com`, guardar el perfil (eso dispara `reclamarAdminSiCorresponde`) y aprobar una solicitud de prueba desde `/admin/solicitudes` para cerrar el circuito.
