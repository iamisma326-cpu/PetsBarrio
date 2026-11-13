# Plan: detectar boletas compartidas que nadie abrió

## El problema

Hoy la clínica puede mandar una boleta por WhatsApp y **ver si el tutor la abrió**: bajo el folio aparece "Enlace sin abrir" o "Visto hace 1 minuto" (commit `be28927`).

Eso resuelve la mitad. La otra mitad sigue abierta, y es la que cuesta plata:

> El recepcionista emitirá 20 boletas en una tarde. Tres tutores nunca abrirán el link. Nadie se va a enterar, porque para saberlo hay que **leer la tabla fila por fila**.

Un indicador por fila sirve cuando ya estás mirando esa fila. No sirve para encontrar cuáles filas mirar. La boleta que nadie abrió es, exactamente, la que necesita una acción: reenviar el link o cobrarla en persona en la próxima visita.

## Lo que hay que construir

Un **filtro en la caja** que muestre solo las boletas compartidas que siguen sin abrirse, con un contador visible para que el problema no pase desapercibido.

### Comportamiento

- Junto a los filtros actuales de la caja, un selector con tres opciones:
  - **Todas** (por defecto, el comportamiento de hoy)
  - **Sin abrir** — se compartió el enlace y nadie lo abrió
  - **Abiertas** — el tutor ya lo descargó
- El contador va en la etiqueta: `Sin abrir (3)`, no un número suelto al costado.
- Si no hay ninguna sin abrir, la opción muestra `Sin abrir (0)` y **no** se oculta: que el número sea cero es información útil.

### Qué cuenta como "sin abrir"

Una boleta entra en "Sin abrir" cuando se cumplen las tres:

1. Tiene al menos un enlace generado (`invoice_share_links`)
2. **Ninguno** de sus enlaces fue abierto (`lastAccessAt IS NULL` en todos)
3. La boleta no está anulada

Las anuladas quedan fuera aunque nunca se hayan abierto: no hay nada que reenviar.

### Qué NO hacer

- **No agregar una columna nueva a `invoices`.** El estado ya se deriva de `invoice_share_links`, que es la fuente de verdad. Una columna cacheada se desincroniza el día que alguien borre un enlace.
- **No filtrar en el cliente.** La tabla trae hasta 200 comprobantes por rango de fechas; filtrar en memoria daría un contador que ignora lo que quedó fuera del límite. El conteo tiene que salir de la base.
- **No tocar la regla de "el enlace que se abrió, no el último generado"** (ver `share-read.ts`). Es la misma lógica: si cualquier enlace de esa boleta se abrió, la boleta está abierta.

## Implementación

### 1. Consulta — `src/lib/clinic/cash.ts`

`listInvoices(clinicId, from, to)` ya arma el mapa `readByInvoice` en una segunda consulta a `invoiceShareLinks`. Ese mismo mapa sirve para el filtro.

Agregar un parámetro opcional que no rompa las llamadas existentes:

```ts
type ShareFilter = "all" | "unread" | "read";
listInvoices(clinicId, from, to, shareFilter: ShareFilter = "all")
```

El filtro se aplica **después** de construir el mapa, sobre las filas ya traídas:

```ts
// "unread" = tiene enlace y ninguno se abrió
const isUnread = (row) =>
  row.status !== "void" &&
  readByInvoice.has(row.id) &&
  readByInvoice.get(row.id)!.lastAccessAt === null;
```

Y por separado, una función que devuelva el conteo real (sin el `limit 200`):

```ts
export async function countUnreadShared(clinicId: string): Promise<number>
```

Esta consulta es la que alimenta el `Sin abrir (3)`, y **no** puede derivarse de la lista: si hay 30 sin abrir y el límite de la tabla es 200, coinciden; pero el día que cambie el límite el contador mentiría. Un `COUNT(DISTINCT invoice_id)` sobre los enlaces sin abrir, excluyendo anuladas.

### 2. API — `src/app/api/clinics/[clinicId]/invoices/route.ts`

Aceptar `?filter=unread|read`, validado con Zod (enum, default `all`). Devolver también `unreadCount` en la respuesta, para que la etiqueta del selector no dependa de lo que vino en la lista.

### 3. UI — `src/components/clinic/clinic-cash.tsx`

- Tres botones tipo pill junto al selector de fecha, con el estilo ya usado en el módulo.
- El cambio de filtro **refetch** la lista; no se filtra en cliente.
- Reusar el patrón de estado existente (`loading`, `day`) para no introducir otra forma de cargar.
- Cuando el filtro está en "Sin abrir" y no hay resultados, el mensaje vacío no debe decir "No hay cobros registrados" —debería decir algo como "Todas las boletas compartidas fueron abiertas". Es un estado distinto y merece texto distinto.

## Tests

Archivo nuevo: `src/lib/clinic/share-read.test.ts` (extender el existente) o un `share-filter.test.ts` si la lógica crece.

La función de filtro debe ser pura y testeable sin base de datos:

| Caso | Resultado esperado |
|---|---|
| Boleta sin enlace | No entra en "sin abrir" |
| Enlace generado, nunca abierto | Entra en "sin abrir" |
| Enlace generado y abierto | No entra |
| Dos enlaces, uno abierto | **No** entra (la boleta se abrió) |
| Boleta anulada con enlace sin abrir | No entra |
| Boleta anulada con enlace abierto | No entra, en ninguna de las dos listas |

Ese cuarto caso es el que se va a romper si alguien reescribe la lógica pensando en "el último enlace" en vez de "algún enlace".

## Verificación manual

1. Emitir una boleta y compartirla → filtro "Sin abrir" debe mostrar `(1)`
2. Abrir el enlace en una ventana anónima → el contador pasa a `(0)`
3. Anular una boleta sin abrir → el contador baja
4. Generar un segundo enlace para una boleta ya abierta → **sigue contando 0** (no debe reaparecer como sin abrir)

El paso 4 es el error más probable de la implementación.

## Estimación

Media hora de trabajo: una consulta, un parámetro en la ruta, tres botones y seis tests. No hay migración de base de datos.

## Fuera de alcance

- **Enviar recordatorios automáticos.** Requiere el Cloud API de WhatsApp (cuenta Business, plantillas aprobadas). El enlace manual es la decisión vigente.
- **Notificar a la clínica cuando el tutor abre la boleta.** Suena bien, pero sin un canal de notificaciones (que hoy no existe) solo genera ruido dentro de la app.
- **Historial de envíos por boleta.** El dato está (`invoice_share_links` guarda `created_at`, `access_count`), pero no hay demanda: la clínica quiere saber si llegó, no cuántas veces se generó un link.
