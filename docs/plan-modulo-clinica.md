# Plan: completar el módulo de clínica

## Diagnóstico honesto

Tienes razón en la crítica. El módulo **parece** completo por fuera (5 pestañas, 12 endpoints, 7 tablas) pero por dentro le faltan las operaciones que un veterinario hace todos los días. Estos son los huecos concretos, verificados en el código:

### Hueco 1 — No se puede registrar una mascota nueva (el más grave)

`registerPatientSchema` exige `petId: z.string().uuid()`. Es decir: **la clínica solo puede "adoptar" una mascota que ya exista en el pasaporte de un tutor registrado**. Si llega alguien de la calle con su perro, el veterinario:

- No puede crear la mascota
- No puede crear al dueño
- No puede registrar nada

En la vida real, **el 80% de la primera consulta de una clínica es un paciente nuevo**. Hoy el sistema no cubre ese caso. Esto es lo que más se nota como "incompleto".

### Hueco 2 — No hay inventario ni productos

No existe ninguna tabla de productos. Una clínica vende vacunas, antipulgas, alimento, medicamentos. Hoy la caja solo permite escribir una descripción y un precio a mano, sin descuento de stock ni catálogo.

### Hueco 3 — No hay recetas

`clinical_entries` tiene un campo `treatment` de texto libre. Un veterinario emite una **receta** con medicamento, dosis, frecuencia y duración. Eso no existe como estructura.

### Hueco 4 — La caja no es una caja

`invoice_lines` son líneas sueltas, no facturas. No hay:

- Número de comprobante
- Cierre de caja / arqueo del día
- Método de pago (efectivo, tarjeta, Yape)
- Descuentos ni impuestos
- Estado "anulado"

Hoy es un registro de ingresos, no una caja.

### Hueco 5 — Nada de laboratorio ni adjuntos

No hay forma de subir un análisis de sangre, una radiografía o una foto de la lesión. `clinical_entries` es solo texto.

### Hueco 6 — La ficha del paciente es pobre

Muestra peso, temperatura y frecuencia cardíaca. Faltan: vacunas aplicadas por la clínica (distintas de las del pasaporte), desparasitaciones, cirugías, próximos refuerzos, y un timeline real.

### Lo que sí está bien y hay que conservar

- Aislamiento multi-clínica con roles (`owner`, `vet`, `assistant`, `reception`)
- La clínica **lee** el pasaporte del tutor pero no lo modifica — ese es tu diferenciador y no debe romperse
- El flujo tutor solicita → clínica confirma → atención → cobro, que ya funciona

---

## Decisión de alcance

No vamos a construir un sistema veterinario completo (eso es un producto de años). Vamos a cerrar **los huecos que un jurado nota en 3 minutos de demo**, en este orden:

| Fase | Qué | Por qué primero |
|---|---|---|
| **1** | Registro de paciente + dueño | Sin esto el módulo no sirve para un cliente nuevo |
| **2** | Catálogo de productos + inventario | La caja deja de ser texto libre |
| **3** | Recetas estructuradas | Es lo que un vet entrega al tutor |
| **4** | Caja real (facturas, cierre, métodos de pago) | Da la sensación de sistema serio |
| **5** | Adjuntos y laboratorio | Sube mucho la percepción de completitud |

Las fases 1–3 son las que cambian la percepción de "muy simple" a "esto es un sistema". Con eso basta para la feria.

---

## Fase 1 — Registro de paciente y dueño

**El cambio conceptual:** hoy el paciente es una mascota que ya existe. Mañana el paciente puede nacer en la clínica.

### Modelo de datos

`pets.owner_id` es `notNull` y apunta a un usuario de auth. Un tutor sin cuenta necesita un lugar donde vivir. Dos opciones:

**Opción elegida: tutor "sin cuenta" como registro propio.**

Nueva tabla `clinic_owners` (el dueño tal como lo conoce la clínica):

```
id, clinic_id, full_name, phone, email, document_id,
address, district, notes, linked_user_id (nullable), created_at
```

- `linked_user_id` es `null` mientras el tutor no tenga cuenta.
- Cuando el tutor se registra en VetBarrio, se **vincula** y su mascota aparece en su pasaporte.
- Esto respeta tu regla: el pasaporte es del tutor, la clínica solo guarda su propia ficha.

`pets.owner_id` pasa a ser **nullable**, y `clinic_patients` gana `clinic_owner_id` (nullable).

> Cuidado: `owner_id` nullable toca el código del pasaporte. Hay que revisar todas las consultas que asumen un dueño. Está cuantificado en el paso 4.

### Pasos

1. **Migración `0011_clinic_owners.sql`**
   - Tabla `clinic_owners`
   - `pets.owner_id` → nullable
   - `clinic_patients.clinic_owner_id` → nullable, FK
   - Índices: `(clinic_id, phone)`, `(clinic_id, document_id)`

2. **Validaciones** (`src/lib/validation/clinic.ts`)
   - `createClinicOwnerSchema`: nombre, teléfono (formato PE), email opcional, documento opcional
   - `createWalkInPatientSchema`: datos del dueño + mascota (nombre, especie, raza, sexo, nacimiento, peso, alergias, condiciones)
   - Búsqueda por teléfono/documento para evitar duplicados

3. **API**
   - `POST /api/clinics/[clinicId]/owners` — crea tutor de clínica
   - `GET  /api/clinics/[clinicId]/owners?q=` — busca por nombre/teléfono/documento
   - `POST /api/clinics/[clinicId]/patients` — **ampliar**: acepta `petId` existente **o** `newOwner + newPet`
   - `POST /api/clinics/[clinicId]/patients/[petId]/link-owner` — vincula a una cuenta VetBarrio

4. **Auditoría de `owner_id` nullable**
   - `grep -rn "ownerId" src/app src/lib` y revisar cada uso
   - Las vistas del tutor deben filtrar por `ownerId` (nunca asumir nulo)
   - El código QR y el compartir deben dar 404 claro si no hay dueño

5. **UI**
   - Botón **"Nuevo paciente"** en `/clinica/[clinicId]/pacientes`
   - Modal en dos pasos: **Paso 1 — Dueño** (buscar existente o crear) · **Paso 2 — Mascota**
   - Si el teléfono ya existe en la clínica, sugiere al dueño existente
   - En la ficha: aviso "Tutor sin cuenta VetBarrio" + botón *Invitar a crear su pasaporte* (genera un enlace)

6. **Tests**
   - Crear dueño + mascota en un solo POST
   - Rechazo de teléfono duplicado en la misma clínica
   - Paciente creado por clínica aparece en la lista
   - Las consultas del pasaporte ignoran mascotas sin `owner_id`

**Resultado visible:** el veterinario registra a "Juan Pérez / Rocky" en 40 segundos, sin que Juan tenga cuenta.

---

## Fase 2 — Catálogo de productos e inventario

### Modelo

```
clinic_products
  id, clinic_id, sku, name, category (vacuna|medicamento|alimento|insumo|servicio),
  unit, price_cents, cost_cents, stock_current, stock_min, is_active

stock_movements
  id, clinic_id, product_id, delta, reason (venta|compra|ajuste|vencimiento),
  reference_id (invoice_line_id), note, created_by_member_id, created_at
```

El stock **no se edita**: se mueve con movimientos. El `stock_current` es una caché que se recalcula. Así hay historial y se puede auditar.

### Pasos

1. Migración `0012_clinic_products.sql` (2 tablas)
2. Validaciones: `createProductSchema`, `adjustStockSchema`
3. API: `GET/POST /products`, `PATCH /products/[id]`, `GET /products/[id]/movements`, `POST /stock-adjustments`
4. Vincular `invoice_lines.service_id` → también acepta `product_id` (renombrar a `item_id` + `item_kind`)
5. Al cobrar un producto: se crea `stock_movement` de tipo `venta` automáticamente
6. UI: pestaña **Inventario** con tabla, badge de stock bajo, y formulario de ajuste
7. Tests: descuento de stock al facturar, rechazo si no hay stock, alerta de stock mínimo

**Resultado visible:** se cobra una vacuna y el inventario baja solo; aparece "3 unidades, mínimo 5" en rojo.

---

## Fase 3 — Recetas estructuradas

### Modelo

```
prescriptions
  id, clinic_id, clinical_entry_id, pet_id, prescribed_by_member_id,
  instructions, valid_until, created_at

prescription_items
  id, prescription_id, medication_name, dose, frequency, duration_days, quantity, notes
```

### Pasos

1. Migración `0013_prescriptions.sql`
2. Validaciones: `createPrescriptionSchema` con al menos un ítem
3. API: `POST /clinics/[clinicId]/patients/[petId]/prescriptions`, `GET` de listado
4. UI: en la ficha, botón **"Emitir receta"** con editor de líneas (medicamento, dosis, frecuencia, días)
5. Vista imprimible `/clinica/[clinicId]/recetas/[id]/imprimir` con `@media print` — datos de la clínica, paciente, tutor, medicamentos y firma
6. Tests: receta sin ítems rechazada, receta visible en la ficha

**Resultado visible:** se emite una receta y se imprime en papel con el logo de la clínica. Es el detalle que más impresiona en una demo.

---

## Fase 4 — Caja real

### Modelo

```
invoices
  id, clinic_id, number (correlativo por clínica), client_user_id, clinic_owner_id,
  pet_id, appointment_id, subtotal_cents, discount_cents, tax_cents, total_cents,
  payment_method (efectivo|tarjeta|yape|plin|transferencia),
  status (draft|paid|void), issued_at, paid_at, voided_at, void_reason,
  created_by_member_id

cash_sessions
  id, clinic_id, opened_by_member_id, opened_at, closed_at,
  opening_cents, counted_cents, expected_cents, difference_cents, notes
```

`invoice_lines` gana `invoice_id`. El total se calcula en el servidor, nunca en el cliente.

### Pasos

1. Migración `0014_cash_module.sql`
2. Correlativo por clínica con `MAX(number)` bajo transacción (evitar carreras)
3. API: `POST /invoices` (con líneas), `PATCH /invoices/[id]/pay`, `POST /invoices/[id]/void`, `POST /cash-sessions/open|close`, `GET /cash-sessions/report`
4. UI: caja con tres bloques — **Cobros del día**, **Cierre de caja** (arqueo con diferencia), **Historial**
5. Anular factura revierte stock
6. Tests: correlativo no se repite con dos cobros simultáneos, total calculado en servidor, cierre cuadra con los pagos

**Resultado visible:** se abre caja, se cobra, se cierra y sale "Diferencia: S/ 0.00". Eso es lo que un administrador de clínica quiere ver.

---

## Fase 5 — Adjuntos y laboratorio

### Modelo

```
clinical_attachments
  id, clinic_id, clinical_entry_id, object_key, file_name, mime_type,
  size_bytes, kind (radiografia|analisis|foto|otro), uploaded_by_member_id, created_at
```

Usa el **Object Storage de Neon**, que ya está en tu stack.

### Pasos

1. Migración `0015_attachments.sql`
2. API de subida con URL prefirmada (no pasar el archivo por el servidor de Next)
3. Validar tipo MIME y tamaño máximo (10 MB)
4. Visor en la ficha con miniaturas y descarga
5. Tests: subida, rechazo de tipo no permitido, borrado lógico

**Resultado visible:** se sube una radiografía y se ve en la historia clínica.

---

## Orden de ejecución y esfuerzo

| Fase | Alcance | Esfuerzo | Cambia la percepción |
|---|---|---|---|
| 1 | Dueño + paciente nuevo | Alto (toca `pets`) | ★★★★★ |
| 2 | Inventario | Medio | ★★★★ |
| 3 | Recetas + impresión | Bajo | ★★★★★ |
| 4 | Caja real | Medio | ★★★★ |
| 5 | Adjuntos | Bajo | ★★★ |

**Recomendación:** hacer 1 y 3 primero (alto impacto, y la 3 es rápida), después 2 y 4, y la 5 solo si sobra tiempo.

---

## Riesgos y decisiones que necesito de ti

1. **`pets.owner_id` nullable** — es el cambio más invasivo del plan. Afecta al pasaporte, al QR y al compartir. Alternativa más segura: dejar `owner_id` obligatorio y crear un usuario "fantasma" por cada tutor de clínica. Es menos limpio pero no toca el código existente. **¿Cuál prefieres?**

2. **Vinculación posterior** — cuando un tutor sin cuenta se registra, ¿queremos fusionar automáticamente por email/teléfono? Es potente pero peligroso (podría unir dos personas distintas). Sugiero **invitación manual con enlace**, no fusión automática.

3. **Correlativo de facturas** — ¿empieza en 0001 por clínica, o con un prefijo por año (`2026-0001`)? Lo segundo es lo que hace SUNAT en Perú.

4. **La feria** — ¿cuánto tiempo real tienes? Si son menos de 10 días, haría solo fases 1 y 3.

Dime tus respuestas a estos 4 puntos y arranco por la Fase 1.
