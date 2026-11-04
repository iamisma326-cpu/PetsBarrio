# VetBarrio: plan de implementación

> **Para implementar:** seguir las tareas en orden y validar cada entrega antes de avanzar.

**Objetivo:** construir **VetBarrio**, una plataforma donde el tutor mantiene un pasaporte de salud digital y puede compartirlo de forma temporal, selectiva y revocable con una veterinaria, además de facilitar el reencuentro de mascotas perdidas sin diagnosticar ni sustituir al profesional.

**Arquitectura:** aplicación web full-stack, responsive, con Next.js y TypeScript. Neon aloja PostgreSQL y Drizzle gestiona únicamente el esquema de negocio; **Neon Auth (Managed Better Auth)** gestiona cuentas y sesiones. El servidor autentica y autoriza cada operación; el cliente nunca se conecta directamente a la base de datos. El producto central es un pasaporte de salud normalizado con enlaces/QR de consulta de alcance limitado, expiración y revocación; el QR de collar es una función separada que solo expone una ficha de contacto opt-in. El MVP evita servicios de pago: mapas con Leaflet/OpenStreetMap, códigos QR generados localmente y recordatorios dentro de la aplicación.

**Tecnologías propuestas:** Next.js App Router, TypeScript, PostgreSQL en Neon, Drizzle ORM, Neon Auth (`@neon/auth`, basado en Better Auth), Zod, Leaflet, OpenStreetMap y Vitest/Playwright. Vercel Hobby como hosting inicial. Verificar versiones compatibles, disponibilidad regional y los límites vigentes de los planes gratuitos antes de desplegar.

---

## 1. Contexto y alcance

### Problema

Cuando una mascota cambia de veterinaria, viaja o recibe atención de urgencia, su historial puede quedarse en un carnet físico, mensajes o sistemas que no se comunican. Esto dificulta que el tutor comparta información útil y actualizada con un nuevo profesional. A la vez, los avisos de mascotas perdidas y encontradas se publican en grupos separados.

### Propuesta de valor

**VetBarrio** se diferencia por hacer portable y controlable el historial básico de salud:

1. **Pasaporte de salud portátil:** vacunas, cuidados y atenciones organizadas en un historial consultable desde una sola ficha.
2. **Compartir con una veterinaria:** el tutor genera un enlace o QR temporal, de solo lectura y revocable, elige qué categorías compartir y puede consultar cuándo se accedió. El profesional destinatario no obtiene acceso permanente a la cuenta del tutor.
3. **QR de identificación para collar:** experiencia separada del pasaporte clínico; muestra únicamente datos de contacto que el tutor autorizó explícitamente.
4. **Reencuentro comunitario:** reportes de mascotas perdidas/encontradas y sugerencias de coincidencia por reglas, con confirmación humana.
5. **Prevención comunitaria (extensión):** conteos agregados de diagnósticos ingresados por veterinarios aprobados, nunca presentados como diagnóstico o alerta oficial.

**Mensaje corto para la feria:** “El historial de tu mascota viaja contigo: tú decides qué compartir, con qué veterinaria y por cuánto tiempo”.

### Usuarios y permisos

- **Tutor:** administra su perfil y sus mascotas; registra eventos permitidos; crea reportes de pérdida y consulta el panel público.
- **Veterinario aprobado:** consulta, con autorización temporal del tutor, el pasaporte compartido; registra atenciones y diagnósticos solo en mascotas y clínicas autorizadas.
- **Administrador:** aprueba veterinarios y clínicas, modera reportes y administra catálogos.
- **Visitante:** consulta únicamente la ficha pública mínima de un QR de collar y el directorio público.

La asignación de un rol no basta para autorizar el acceso: cada operación debe comprobar también la relación con el recurso (por ejemplo, que el tutor sea dueño de la mascota o que el veterinario pertenezca a la clínica de la atención).

### Alcance del MVP para la feria

- Registro e inicio de sesión.
- Registro de mascota y pasaporte con vacunas, cuidados y atenciones disponibles.
- Crear una autorización temporal de solo lectura para compartir categorías del pasaporte; ver, expirar y revocar autorizaciones.
- Página de consulta para la veterinaria receptora que no requiere crear una cuenta de tutor ni permite modificar el historial compartido.
- QR revocable de collar con ficha pública opt-in y datos mínimos, separado del acceso al pasaporte.
- Flujo demostrable: crear mascota → registrar vacuna → compartir el pasaporte mediante QR/enlace temporal → consultar como veterinaria → revocar acceso.
- Datos sintéticos visibles como tales. Reportes perdidos/encontrados, mapa y panel preventivo quedan como módulos posteriores al flujo central.
- Interfaz responsive mobile-first para celular, tablet y escritorio; todos los flujos principales deben ser utilizables en pantallas pequeñas sin scroll horizontal.
- Estados vacíos, errores y datos de demostración.

### Fuera del MVP

- Diagnóstico automatizado, reconocimiento facial, identificación biométrica o recomendación de tratamientos.
- Alertas oficiales, despacho de emergencias, geolocalización en tiempo real o navegación garantizada.
- Pagos, venta de medicamentos, teleconsulta, receta electrónica y expedientes clínicos avanzados.
- Envío de SMS, WhatsApp o correo que dependa de proveedores con cobro o límites no verificados.
- Carga de fotos persistentes hasta elegir y validar un almacenamiento con condiciones gratuitas adecuadas. En la feria puede usarse contenido de muestra local con autorización.

### Supuestos que debe confirmar el equipo antes de iniciar

- Nombre y alcance geográfico de la demo (recomendado: un distrito).
- Si se usarán datos ficticios o datos reales con consentimiento.
- Qué integrantes harán frontend, backend, base de datos y presentación.
- Disponibilidad de un veterinario para revisar los textos y el catálogo preventivo.
- Límites gratuitos actuales de Neon y de la plataforma donde se publique la aplicación.

---

## 2. Criterios de aceptación

1. Un tutor puede crear una cuenta, registrar una mascota y ver únicamente sus mascotas y registros autorizados.
2. Un tutor puede registrar una vacuna con fecha, vacuna y fecha de próxima dosis opcional; la base de datos rechaza referencias inválidas y fechas imposibles.
3. El tutor crea una autorización para compartir categorías seleccionadas del pasaporte, con expiración explícita y acceso de solo lectura.
4. El sistema genera un token criptográficamente aleatorio, guarda solo su hash y permite revocar el permiso antes de su vencimiento.
5. El destinatario no puede consultar registros fuera del alcance, acceder después de expiración/revocación ni modificar la ficha; los accesos quedan auditados sin guardar el token original.
6. El QR de collar no concede acceso al pasaporte clínico y no revela correo, dirección, historial ni ubicación precisa.
7. El tutor puede consultar y revocar las autorizaciones activas; la interfaz explica qué datos se comparten y durante cuánto tiempo antes de confirmar.
8. Los datos sintéticos están claramente etiquetados y el producto no presenta resultados como fuente oficial ni como diagnóstico.
9. Las validaciones se ejecutan en servidor y las restricciones críticas también existen en PostgreSQL.
10. No se requieren APIs de pago para el flujo principal de demostración.
11. Tests de dominio, autorización, expiración, revocación y privacidad pasan en CI o localmente.
12. Login, registro, gestión del pasaporte, creación/consulta/revocación de enlaces y QR funcionan en viewport móvil, tablet y escritorio, sin contenido cortado ni scroll horizontal.
13. Neon Auth gestiona registro, inicio/cierre de sesión y sesiones; una ruta protegida rechaza requests anónimos en servidor.

---

## 3. Arquitectura y estructura propuesta

Si el repositorio sigue vacío, inicializar una aplicación en la raíz con esta estructura. Si durante la implementación ya existe una estructura distinta, mantener la arquitectura equivalente y adaptar las rutas sin duplicar módulos.

```text
src/
  app/
    (auth)/auth/[path]/page.tsx
    (dashboard)/dashboard/page.tsx
    (dashboard)/pets/page.tsx
    (dashboard)/pets/new/page.tsx
    (dashboard)/pets/[petId]/page.tsx
    (dashboard)/pets/[petId]/vaccinations/page.tsx
    (dashboard)/pets/[petId]/share/page.tsx
    (dashboard)/reports/page.tsx
    (dashboard)/reports/new/page.tsx
    (public)/qr/[token]/page.tsx
    (public)/share/[token]/page.tsx
    (public)/map/page.tsx
    (public)/prevention/page.tsx
    api/auth/[...path]/route.ts
    api/qr/[token]/route.ts
    api/share/[token]/route.ts
  components/
    forms/
    pets/
    reports/
    map/
    ui/
  db/
    client.ts
    schema/
      auth.ts
      geography.ts
      users.ts
      clinics.ts
      pets.ts
      medical.ts
      qr.ts
      record-sharing.ts
      reports.ts
    migrations/
    seed.ts
  lib/
    auth.ts
    permissions.ts
    validation/
    matching/
    privacy/
  services/
    pets.ts
    vaccinations.ts
    qr.ts
    record-sharing.ts
    reports.ts
    prevention.ts
    clinics.ts
  tests/
    unit/
    integration/
    e2e/
```

### Reglas de arquitectura

- Los componentes de interfaz no ejecutan SQL ni contienen reglas de autorización.
- Las operaciones se implementan en acciones/handlers de servidor que llaman a servicios de dominio.
- Los servicios reciben el usuario autenticado y verifican permisos antes de leer o modificar recursos.
- Drizzle se usa en servidor únicamente. No se expone `DATABASE_URL` al navegador.
- Zod valida entradas; los errores se convierten en mensajes útiles sin filtrar trazas o datos sensibles.
- Mantener separación entre Neon Auth (cuentas/sesiones en el esquema gestionado `neon_auth`) y perfil de negocio (tutores/veterinarios); no definir ni migrar las tablas administradas por Auth con Drizzle.
- Usar migraciones revisables y reproducibles; no cambiar el esquema manualmente en producción.

### Requisitos responsive

- Diseñar **mobile-first**: contenido y acciones principales disponibles desde anchos de 320 px en adelante; usar breakpoints del sistema CSS/componentes y verificar, como mínimo, 375 px (móvil), 768 px (tablet) y 1280 px (escritorio).
- No debe haber scroll horizontal global, texto cortado ni controles inaccesibles. Formularios usan una columna en móvil y se expanden solo cuando el espacio lo permite.
- Navegación móvil compacta con controles accesibles; botones y áreas táctiles cómodas; estados de foco visibles y formularios utilizables con teclado y lector de pantalla.
- Carnet e historial pasan a tarjetas/listas en móvil en vez de tablas anchas; los elementos de compartir, copiar enlace, mostrar/descargar QR y revocar deben ser utilizables con una mano.
- El mapa, si se implementa, debe tener altura y controles utilizables en móvil, además de vista alternativa en lista. No ocultar información necesaria detrás de hover.
- Mantener jerarquía visual y acciones equivalentes entre tamaños: responsive no significa eliminar funciones en móvil.

---

## 4. Modelo de datos y normalización

### Criterios de normalización

El diseño busca cumplir **3FN**: cada entidad representa un concepto, los atributos dependen de la clave de su tabla y los catálogos/relaciones repetidas se almacenan una sola vez. No duplicar nombre del tutor dentro de mascota, nombre de vacuna dentro de aplicación, nombre de distrito dentro del reporte o nombre de clínica dentro de atención. La interfaz puede componer esos datos con joins o consultas de lectura.

Neon Auth administra usuarios y sesiones como Managed Better Auth en el esquema `neon_auth`. No crear sus tablas con Drizzle, no ejecutar migraciones de Better Auth autogestionado y no volver a almacenar contraseñas ni copiar su correo en tablas de dominio. Los perfiles de dominio guardan el ID de Neon Auth como identificador de usuario. Crear una FK al esquema gestionado solo si Neon Auth permite de forma compatible referenciarlo; de lo contrario, validar la existencia de identidad desde el servidor y documentar esa frontera.

### Entidades propuestas

| Tabla | Propósito y columnas principales |
|---|---|
| `user_profiles` | Extensión del usuario autenticado: `user_id` PK/FK, `display_name`, `phone_e164` opcional, `district_id` opcional, `created_at`, `updated_at`. No repetir email ni contraseña. |
| `roles` | Catálogo estable: `id`, `code` (`tutor`, `veterinarian`, `admin`), `name`. |
| `user_roles` | Relación N:M: `user_id`, `role_id`, `granted_by`, `granted_at`; PK compuesta. El alta de `veterinarian` requiere aprobación. |
| `regions` | Departamentos/regiones del Perú: `id`, `code` opcional, `name`. |
| `provinces` | `id`, `region_id`, `name`; unicidad por `(region_id, name)`. |
| `districts` | `id`, `province_id`, `name`; unicidad por `(province_id, name)`. Usar códigos oficiales solo después de comprobar fuente y licencia. |
| `species` | Catálogo: `id`, `code`, `name`; ejemplos iniciales: perro, gato, otro. |
| `breeds` | Catálogo dependiente de especie: `id`, `species_id`, `name`; unicidad por `(species_id, name)`. Permitir raza desconocida como `NULL`, no inventar una raza. |
| `pets` | `id`, `owner_user_id`, `name`, `species_id`, `breed_id` nullable, `sex` nullable, `birth_date` nullable, `birth_date_is_estimated`, `sterilized` nullable, `microchip_code` nullable, `district_id` nullable, `created_at`, `updated_at`, `archived_at`. |
| `clinics` | `id`, `name`, `district_id`, dirección pública opcional, teléfono público opcional, latitud/longitud aproximadas, `is_published`, `created_at`. No almacenar aquí los miembros del personal. |
| `clinic_memberships` | Relación N:M entre clínica y usuario veterinario: `clinic_id`, `user_id`, `membership_role`, `approved_at`; unicidad por clínica/usuario. |
| `vaccine_catalog` | Catálogo: `id`, `code`, `name`, `species_id` nullable si aplica a varias especies, `is_active`. Los intervalos clínicos no se codifican como consejo automático sin validación profesional. |
| `medical_visits` | `id`, `pet_id`, `clinic_id` nullable, `veterinarian_user_id`, `visited_at`, `summary` privada, `created_at`. Solo veterinarios aprobados registran una atención clínica. |
| `vaccination_records` | `id`, `pet_id`, `vaccine_id`, `medical_visit_id` nullable, `administered_at`, `next_due_on` nullable, `lot_number` nullable, `recorded_by_user_id`, `created_at`. |
| `care_catalog` | Catálogo de cuidados preventivos no diagnósticos, por ejemplo desparasitación. |
| `care_events` | `id`, `pet_id`, `care_type_id`, `performed_on`, `next_due_on` nullable, `recorded_by_user_id`, `medical_visit_id` nullable, `notes` privadas opcionales. |
| `disease_catalog` | Catálogo curado por veterinario: `id`, `code`, `name`, `is_reportable`, `is_active`. Usar términos controlados y evitar permitir diagnósticos libres al público. |
| `diagnoses` | `id`, `medical_visit_id`, `disease_id`, `diagnosed_at`, `is_confirmed`, `created_at`. Solo un veterinario aprobado puede crear/editar. |
| `qr_tokens` | `id`, `pet_id`, `token_hash` único, `created_at`, `revoked_at`, preferencias de campos públicos opt-in. No almacenar el token original. |
| `record_share_grants` | Autorizaciones de acceso temporal al pasaporte: `id`, `pet_id`, `created_by_user_id`, `token_hash` único, `recipient_clinic_id` nullable, `created_at`, `expires_at`, `revoked_at`. El token original solo se entrega al crear el permiso y nunca se persiste. |
| `record_share_scopes` | Catálogo de categorías compartibles, por ejemplo `vaccinations`, `care_events`, `visits`; `id`, `code` único, `label`, `is_active`. Mantiene normalizadas las categorías en vez de guardar listas separadas por comas o JSON. |
| `record_share_grant_scopes` | Relación N:M entre autorización y categorías: `grant_id`, `scope_id`; PK compuesta. |
| `record_share_access_events` | Auditoría mínima: `id`, `grant_id`, `accessed_at`, `event_type`, `recipient_clinic_id` nullable. No registrar token, historial clínico, IP completa ni datos personales innecesarios. Definir retención. |
| `lost_pet_reports` | `id`, `pet_id`, `created_by_user_id`, `last_seen_at`, `district_id`, coordenadas aproximadas opcionales, `description`, `status`, `resolved_at`, `created_at`, `updated_at`. |
| `found_pet_reports` | `id`, `created_by_user_id`, `species_id`, `breed_id` nullable, `found_at`, `district_id`, coordenadas aproximadas opcionales, `description`, `status`, `created_at`, `updated_at`. No exigir que la mascota encontrada ya esté en el sistema. |
| `potential_matches` | `id`, `lost_report_id`, `found_report_id`, `score`, `matched_on`, `status` (`suggested`, `confirmed`, `dismissed`); unicidad por par de reportes. La coincidencia final la confirman usuarios. |
| `campaigns` (MVP opcional) | `id`, `clinic_id`, `title`, `starts_at`, `ends_at`, `district_id`, `description`, `is_published`. Para campañas de vacunación/esterilización. |

### Relaciones principales

- Un usuario tutor tiene muchos `pets`; una mascota pertenece a un tutor.
- Una especie tiene muchas razas; cada raza pertenece a una especie.
- Un usuario puede tener varios roles y una clínica varios miembros.
- Una mascota tiene muchas atenciones, vacunas, cuidados y reportes de pérdida.
- Una atención puede tener diagnósticos y registros de vacunas.
- Un token QR pertenece a una mascota; una mascota puede tener varios tokens históricos, pero como máximo uno activo.
- Una mascota puede tener varias autorizaciones históricas; cada autorización tiene una o más categorías mediante tabla puente, puede revocarse y expira obligatoriamente.
- El QR de collar y las autorizaciones de pasaporte son entidades y flujos separados: ningún token de collar permite leer datos médicos.
- Un reporte perdido puede sugerirse con varios reportes encontrados y viceversa.
- La geografía se modela jerárquicamente para evitar repetir departamento/provincia/distrito en cada registro.

### Restricciones y tipos

- PK UUID generadas en servidor o PostgreSQL; FK explícitas en todas las relaciones.
- Email gestionado por el sistema de autenticación; teléfono en formato E.164 si se captura.
- `NOT NULL` para campos esenciales; `NULL` únicamente cuando el dato pueda desconocerse.
- `CHECK (next_due_on IS NULL OR next_due_on >= administered_at::date)` adaptado al tipo elegido y zona horaria del producto.
- `CHECK` para latitud `BETWEEN -90 AND 90` y longitud `BETWEEN -180 AND 180`; ambas coordenadas deben estar presentes o ambas ser `NULL`.
- `CHECK` de fechas: nacimiento no futuro; visita no posterior a un límite razonable definido por producto; cierre posterior a creación.
- Unicidad de `microchip_code` cuando no sea `NULL`, normalizado antes de persistir.
- Índices en cada FK consultada y en filtros frecuentes; índices compuestos basados en las consultas de la aplicación.
- Estados mediante catálogo o `CHECK` limitado si el conjunto es pequeño y estable. Mantener sus valores sincronizados con tipos del servidor.
- Montos no aplican al MVP; si se añaden precios a campañas, guardarlos como `NUMERIC`, nunca `FLOAT`.
- Tiempos técnicos en `TIMESTAMPTZ` UTC; fechas civiles (nacimiento, administración, vencimiento) en `DATE` cuando no requieran hora.
- Definir reglas `ON DELETE` deliberadamente: preservar historial; preferir archivado/anulación y `RESTRICT` para entidades clínicas, no borrar en cascada expedientes sin decisión de privacidad documentada.

### Índices iniciales

- `pets(owner_user_id, archived_at)`.
- `vaccination_records(pet_id, administered_at DESC)` y parcial sobre `next_due_on` no nulo.
- `medical_visits(pet_id, visited_at DESC)` y `(veterinarian_user_id, visited_at DESC)`.
- `diagnoses(disease_id, diagnosed_at)` y FK a atención.
- `lost_pet_reports(status, district_id, last_seen_at DESC)` con índice parcial para estado activo.
- `found_pet_reports(status, district_id, found_at DESC)` con índice parcial para estado activo.
- `potential_matches(lost_report_id, status)` y `potential_matches(found_report_id, status)`.
- `record_share_grants(pet_id, expires_at)` para el historial del tutor y un índice único sobre `token_hash`.
- `record_share_access_events(grant_id, accessed_at DESC)` para auditoría acotada.
- Agregar índices adicionales solo tras identificar filtros reales o revisar `EXPLAIN` con datos de prueba representativos.

### Panel preventivo y privacidad estadística

- Fuente: diagnósticos confirmados asociados a una atención ingresada por veterinario aprobado.
- La zona debe ser el distrito que el producto defina como epidemiológicamente útil; no asumir que la residencia de la mascota equivale al lugar de exposición. Si no se recoge ubicación de exposición con consentimiento, describir la métrica como distribución por distrito registrado, no como foco de contagio.
- Consultar por enfermedad, distrito y semana/mes; contar mascotas distintas, no filas de diagnóstico.
- Mostrar un grupo solo cuando tenga al menos **5 mascotas distintas**; ocultar o agrupar el resto como “datos insuficientes”.
- No mostrar nombre, clínica, fecha exacta, coordenada, ficha QR ni identificador de mascota en el panel.
- Los datos de demo llevan una etiqueta persistente de “simulados”; no presentarlos como vigilancia oficial.
- El panel describe registros cargados en la plataforma, no prevalencia real ni riesgo garantizado.

---

## 5. Seguridad, privacidad y buenas prácticas

### Autenticación y autorización

- Neon Auth administra registro, sesiones y hashing de contraseña como Managed Better Auth. En Next.js usar `@neon/auth`, no el cliente bare `better-auth/client`; seguir la guía vigente para versiones instaladas.
- No guardar contraseñas en tablas de dominio ni escribirlas en logs.
- Sesiones seguras: cookies `HttpOnly`, `Secure` en producción, `SameSite` adecuado, expiración y cierre de sesión.
- Separar funciones de autorización (`lib/permissions.ts`) y probar accesos de tutor, veterinario, administrador y visitante.
- Validar ownership y membresía en el servidor en cada lectura/modificación; no confiar en IDs ocultos de formularios.
- Las mutaciones críticas comprueban rol aprobado y estado de clínica en la misma operación lógica.
- Usar consultas parametrizadas del ORM; no concatenar SQL con datos del usuario.

### QR público

- Generar token criptográficamente aleatorio (al menos 32 bytes) y codificarlo como URL no enumerable.
- Guardar hash SHA-256 del token; nunca registrar token en logs ni analytics.
- Revocación inmediata y rotación del token.
- El QR de collar entrega solo una ficha de identificación opt-in; no usarlo como acceso al pasaporte clínico.
- Para compartir historial, crear una autorización distinta, con expiración obligatoria, categorías autorizadas y revocación inmediata.
- Resolver permisos y alcance en el servidor en cada petición; no emitir una URL que contenga datos clínicos ni guardar el historial en el cliente/QR.
- Mostrar al tutor el alcance, el destinatario opcional y la fecha/hora de vencimiento antes de crear el permiso.
- No habilitar acceso indefinido. El MVP debe fijar una duración máxima conservadora y permitir al tutor elegir una duración menor.
- Para la primera versión, el enlace es una credencial tipo bearer: cualquiera que lo reciba podría abrirlo hasta que expire o se revoque. Advertirlo al tutor y limitar scopes/duración; el enlace no acredita por sí solo la identidad de una clínica.
- La página del profesional es de solo lectura, no-indexable (`noindex`), con `Cache-Control: no-store` y `Referrer-Policy: no-referrer`; no presenta datos fuera de los scopes autorizados ni carga recursos de terceros que puedan recibir la URL.
- Redactar tokens de compartir de logs de servidor/proxy/analítica; no incluirlos en trazas, reportes de errores ni referrers.
- Mantener registros mínimos de acceso y una pantalla para revisar/revocar autorizaciones activas.
- Respuesta pública permitida solo con datos explícitamente seleccionados por el dueño; no exponer dirección, correo, historial o teléfono por defecto.
- Si se ofrece un teléfono visible, explicar que será público para cualquiera con el QR y exigir opt-in explícito.
- Limitar frecuencia de peticiones al endpoint QR y devolver respuesta neutra para tokens inválidos/revocados.

### Datos y operación

- Variables secretas en entorno local y gestor de secretos del hosting; `.env*` fuera de Git excepto `.env.example` sin valores reales.
- Usar un rol de base de datos de aplicación con permisos mínimos; no usar credenciales administrativas para la aplicación.
- HTTPS en despliegue, CORS cerrado al dominio necesario, protección CSRF donde aplique, headers de seguridad y dependencias actualizadas.
- Registrar eventos de auditoría mínimos para aprobación de veterinarios y cambios clínicos, evitando datos personales en logs.
- Definir retención y eliminación de cuenta/datos; no incluir datos sensibles en analítica.
- Preparar política simple de privacidad, consentimiento para perfil QR y autorización de datos de demostración.
- Aplicar rate limiting básico a registro, login, QR y creación de reportes. Si el limitador requiere un servicio externo, tener alternativa local para la demo y verificar el plan gratuito.
- Para una siguiente versión, considerar verificación del destinatario (cuenta profesional aprobada o código de un solo uso por canal independiente) antes de mostrar datos sensibles; no asumir que conocer el enlace prueba la identidad del veterinario.
- Considerar RLS de PostgreSQL como defensa adicional solo si se implementa correctamente: conexión de aplicación no propietaria, `SET LOCAL` por transacción para identidad, políticas probadas con roles reales y sin reutilizar contexto entre conexiones del pool. La autorización del servidor sigue siendo obligatoria.

### Imágenes y mapas

- En el MVP, no guardar archivos de usuario en PostgreSQL ni asumir que el disco local de producción es persistente.
- Si se habilitan fotos, elegir almacenamiento con plan gratuito vigente, límites claros, URLs privadas o firmadas, validación MIME/tamaño, re-encode de imágenes y política de borrado. No incorporar un proveedor hasta verificar esa condición.
- Leaflet es una librería gratuita; los mosaicos OpenStreetMap tienen política de uso y no son un servicio ilimitado garantizado. Para demo pequeña, atribuir correctamente el mapa y revisar la política del servidor de tiles; geocodificación no es necesaria: seleccionar distrito y opcionalmente marcar ubicación aproximada.
- No colocar datos personales dentro de marcadores públicos. Redondear/perturbar coordenadas antes de publicarlas.

---

## 6. Servicios gratuitos y dependencias externas

| Necesidad | Propuesta para el MVP | Restricción/precaución |
|---|---|---|
| Base de datos | Neon PostgreSQL | Confirmar cuotas, suspensión por inactividad, conexiones y política actual del plan gratuito. |
| ORM/migraciones | Drizzle ORM | Código abierto; migraciones versionadas en el repositorio. |
| Mapa | Leaflet + OpenStreetMap | Atribución y política de tiles; no prometer disponibilidad ilimitada. |
| QR | Librería open source de QR en el servidor/navegador | No requiere API externa. |
| Validación | Zod | Validar siempre en servidor aunque haya validación de interfaz. |
| Tests | Vitest + Playwright | Usar datos ficticios y base aislada/local o rama Neon separada. |
| Hosting | **Vercel Hobby** como destino preferido para la demo Next.js | Confirmar que el uso académico/personal cumple los términos vigentes del plan y revisar límites de despliegues, funciones y ancho de banda. Mantener el despliegue sin servicios pagos obligatorios. |
| Email/notificaciones | No requeridos en la demo | Recordatorios visibles en dashboard; evitar depender de API de pago. |
| Fotos | No persistentes en la primera versión | Elegir proveedor solo después de validar plan gratuito y privacidad. |

No usar “gratis” como sinónimo de ilimitado: documentar en README los límites y la fecha en que se revisaron.

---

## 7. Plan de trabajo detallado

### Fase 0: definir la demo y preparar el repositorio

#### Tarea 1: cerrar alcance del MVP

**Objetivo:** acordar una historia de demostración breve y una única zona piloto.

**Entregables:** distrito elegido, roles de usuarios, datos simulados o consentidos, flujo de demo de 3–5 minutos y lista de funciones fuera de alcance.

**Validación:** cada función del MVP tiene usuario, problema que resuelve y criterio observable; no se presenta la app como servicio oficial.

#### Tarea 2: inicializar aplicación y controles de calidad

**Archivos esperados:** `package.json`, `tsconfig.json`, `next.config.ts`, configuración de lint/format, `.env.example`, `.gitignore`, `README.md`.

**Pasos:** crear Next.js con TypeScript; habilitar modo estricto; definir comandos `dev`, `build`, `lint`, `typecheck`, `test`; excluir secretos; documentar versiones y requisitos de ejecución.

**Validación:** instalación limpia, servidor local, lint y typecheck iniciales pasan.

#### Tarea 3: documentar arquitectura y decisiones de privacidad

**Archivos:** `docs/architecture.md`, `docs/privacy-and-demo-data.md`.

**Pasos:** dibujar módulos y relaciones principales; registrar decisiones de no diagnóstico, separación entre QR de collar y enlace de pasaporte, acceso bearer temporal, scopes, expiración/revocación, agregación mínima y política de fotos.

**Validación:** una persona ajena al equipo puede explicar el flujo sin inferir que la herramienta reemplaza a un profesional.

### Fase 1: base de datos Neon, Neon Auth y autenticación

#### Tarea 4: crear conexión a Neon

**Archivos:** `src/db/client.ts`, `.env.example`, `src/db/schema/index.ts`, `neon.ts`.

**Pasos:** configurar la conexión de servidor con Drizzle; declarar `auth: true` en `neon.ts` y provisionar Managed Auth en la rama/proyecto; validar variables al iniciar; no exportar cliente de BD desde módulos de navegador. Confirmar que el proyecto Neon está en región AWS compatible con Auth y no depende de IP Allow ni Private Networking que impidan habilitarlo.

**Tests:** test de configuración que falla claramente cuando falta `DATABASE_URL`; smoke test de consulta en entorno de desarrollo; verificar que la rama tiene `NEON_AUTH_BASE_URL` disponible después de provisionar.

**Validación:** conexión correcta a una base de desarrollo sin imprimir credenciales.

#### Tarea 5: definir tablas base de identidad y geografía

**Archivos:** `src/db/schema/users.ts`, `geography.ts`, `drizzle.config.ts`. No crear `src/db/schema/auth.ts` para tablas gestionadas por Neon Auth.

**Pasos:** crear perfiles de dominio, roles y jerarquía región/provincia/distrito; el ID de cuenta proviene de Neon Auth; añadir PK, FK, unique, not-null e índices a las tablas propias de la aplicación. Mantener el esquema `neon_auth` fuera de las migraciones de Drizzle.

**Tests:** migración en base vacía; test de unicidad de distrito dentro de provincia y de roles duplicados.

**Validación:** migraciones repetibles y esquema SQL generado revisado antes de aplicar.

#### Tarea 6: implementar autenticación y guards de permisos

**Archivos:** `src/lib/auth/server.ts`, `src/lib/auth/client.ts`, `src/lib/permissions.ts`, `src/app/auth/[path]/page.tsx`, `src/app/api/auth/[...path]/route.ts`, `src/proxy.ts` o `src/middleware.ts` según versión de Next.js, tests de autorización.

**Pasos:** usar `createNeonAuth` de `@neon/auth/next/server` y `createAuthClient` de `@neon/auth/next`; conectar el catch-all handler y middleware oficial según la versión de Next.js; implementar UI de registro/login/logout y perfil inicial; validar sesión dentro de cada Route Handler/Server Action antes de acceder a datos; alta manual o aprobación administrativa de veterinarios; no permitir autoasignación de `admin` o `veterinarian`. No inicializar `betterAuth()`, no agregar un adapter ni correr migraciones propias para Auth.

**Tests:** registro/login/logout, sesión restaurada tras recargar, ruta protegida desde navegador y request directo anónimo, sesión expirada, tutor intentando ruta de veterinario y usuario intentando elevar rol.

**Validación:** todos los casos no autorizados fallan con respuesta segura y sin revelar contenido protegido. Verificar el flujo gestionado de Neon Auth, no solo que exista un formulario o que `auth: true` esté configurado.

### Fase 2: mascotas y carnet

#### Tarea 7: crear catálogos y entidad mascota

**Archivos:** `src/db/schema/pets.ts`, `src/db/schema/medical.ts`, `src/db/seed.ts`.

**Pasos:** definir especie, raza, vacunas, tipos de cuidado y mascota; validar relación raza-especie en servicio además de FK; crear seed idempotente para catálogos iniciales.

**Tests:** rechazar raza incompatible, microchip duplicado y fecha de nacimiento futura.

**Validación:** seed se puede correr más de una vez sin duplicar catálogos.

#### Tarea 8: crear servicios y pantallas de mascota

**Archivos:** `src/services/pets.ts`, `src/lib/validation/pet.ts`, páginas/componentes de mascotas.

**Pasos:** crear/listar/editar/archivar mascotas; limitar consultas por propietario; estados de carga, error y vacío; formularios accesibles.

**Tests:** un tutor no lee, edita ni archiva mascota ajena; campos desconocidos pueden quedar nulos.

**Validación:** flujo completo desde alta hasta ficha de detalle en navegador móvil.

#### Tarea 9: registrar vacunas y cuidados

**Archivos:** migraciones y esquema médico, `src/services/vaccinations.ts`, `src/lib/validation/medical.ts`, páginas del carnet.

**Pasos:** crear registro, listar cronológicamente y mostrar dosis próximas; permitir que el tutor registre un recordatorio propio sin presentarlo como administración verificada; distinguir visiblemente registro de tutor frente a dato registrado por veterinario.

**Tests:** fechas inválidas, mascota ajena, vacuna fuera de catálogo, fecha próxima opcional y atribución correcta de quién registró.

**Validación:** historial muestra fuente de cada entrada y nunca genera una pauta médica automática.

### Fase 3: QR seguro

#### Tarea 10: implementar QR de collar con ficha pública mínima

**Archivos:** `src/db/schema/qr.ts`, `src/services/qr.ts`, `src/app/(public)/qr/[token]/page.tsx`, `src/app/api/qr/[token]/route.ts`.

**Pasos:** emitir token aleatorio de alta entropía; almacenar hash; permitir revocar y rotar; construir página pública con campos de identificación/contacto autorizados por el tutor. Este QR no otorga acceso al pasaporte ni al historial clínico.

**Tests:** token válido, token incorrecto, token revocado, campos ocultos por defecto, el endpoint no devuelve datos clínicos y no filtra hash/token en respuesta/logs.

**Validación:** un visitante escanea QR de demo y ve solo la ficha opt-in; el tutor invalida el QR y la URL deja de servir. Verificar que esa misma URL no permite acceder a vacunas o atenciones.

#### Tarea 10A: modelar permisos temporales del pasaporte

**Archivos:** `src/db/schema/record-sharing.ts`, migración, `src/lib/validation/record-sharing.ts`.

**Pasos:** crear `record_share_grants`, catálogo de scopes, tabla puente y auditoría; imponer FK, unicidad de token hash, vencimiento obligatorio, estado revocado y restricciones temporales; documentar retención de auditoría.

**Tests:** permiso sin expiración no es válido; scope duplicado no se inserta; revocación y vencimiento impiden consulta; token hash único.

**Validación:** el modelo no guarda scopes en columnas JSON/texto separadas por comas ni comparte permisos con el QR de collar.

#### Tarea 10B: crear, consultar y revocar un pasaporte compartido

**Archivos:** `src/services/record-sharing.ts`, `src/app/(dashboard)/pets/[petId]/share/page.tsx`, `src/app/(public)/share/[token]/page.tsx`, `src/app/api/share/[token]/route.ts`.

**Pasos:** permitir al tutor elegir scopes y duración; presentar consentimiento previo; emitir token de alta entropía y guardar su hash; devolver el enlace solo al creador; servir una proyección de lectura usando joins/servicio y scopes autorizados; impedir caché compartida de respuestas privadas; registrar acceso mínimo; añadir lista de permisos activos, expiración y revocación.

**Tests:** tutor dueño crea permiso; no dueño no puede emitirlo; lector ve exactamente los scopes concedidos; acceso posterior a vencimiento o revocación es denegado; destinatario no puede mutar registros; no se filtra token ni datos fuera de scope.

**Validación:** demostración completa “compartir con veterinaria → consultar historial → revocar → comprobar denegación”.

### Fase 4: pérdidas, hallazgos y coincidencias

#### Tarea 11: modelar reportes

**Archivos:** `src/db/schema/reports.ts`, migración, validadores Zod.

**Pasos:** definir estados y transiciones permitidas; guardar distrito y coordenadas aproximadas opcionales; exigir autenticación para crear reportes; registrar quién cambia estado y cuándo si el historial de moderación se incluye.

**Tests:** coordenadas parciales, geografía no válida, transición ilegal y usuario no propietario intentando cerrar reporte.

**Validación:** base de datos rechaza estados y coordenadas inválidas aunque se omita el formulario.

#### Tarea 12: construir flujos de reportes y mapa

**Archivos:** `src/services/reports.ts`, `src/app/(dashboard)/reports/...`, `src/app/(public)/map/page.tsx`, `src/components/map/*`.

**Pasos:** listar activos, crear pérdida/hallazgo, editar y cerrar; mostrar ubicaciones aproximadas con filtros; atribuir Leaflet/OpenStreetMap; ofrecer alternativa en lista para quien no use mapa.

**Tests:** tutor ve su reporte, los públicos solo muestran campos permitidos, filtro por distrito y estados vacíos.

**Validación:** la UI no divulga teléfono/dirección ni posición exacta y funciona con teclado.

#### Tarea 13: añadir sugerencias deterministas de coincidencia

**Archivos:** `src/lib/matching/lost-found.ts`, `src/services/reports.ts`, tests unitarios.

**Pasos:** comparar especie, distrito o distritos cercanos configurados, ventana temporal y palabras/rasgos descriptivos; generar una puntuación explicable; guardar sugerencias con unicidad del par; dejar confirmar/descartar a usuarios.

**Tests:** par compatible, especies incompatibles, reporte cerrado, duplicación de sugerencia y orden estable de puntuación.

**Validación:** la interfaz explica qué criterios coincidieron y aclara que es una sugerencia, no identificación.

### Fase 5: clínicas y prevención

#### Tarea 14: implementar clínicas/campañas

**Archivos:** `src/db/schema/clinics.ts`, `src/services/clinics.ts`, páginas públicas y formulario de administración.

**Pasos:** CRUD restringido a administrador o miembros autorizados; publicación solo tras revisión; datos de contacto expresamente públicos.

**Tests:** visitante no modifica clínica; miembro de clínica no modifica otra clínica; campañas con fechas consistentes.

**Validación:** el directorio filtra por distrito y no expone registros borrador.

#### Tarea 15: aprobar veterinarios y registrar atención/diagnóstico

**Archivos:** esquema médico, `src/services/veterinary.ts`, consola de administración y ficha clínica.

**Pasos:** aprobar identidad/rol de forma manual en el MVP; exigir clínica o relación autorizada; registrar atención y diagnóstico controlado; guardar actor y marcas de tiempo.

**Tests:** veterinario pendiente no registra; veterinario aprobado en clínica A no accede a clínica B; tutor no crea diagnóstico confirmado; historial asociado a mascota correcta.

**Validación:** toda entrada clínica tiene autor aprobado y trazabilidad mínima.

#### Tarea 16: construir agregación preventiva segura

**Archivos:** `src/services/prevention.ts`, `src/app/(public)/prevention/page.tsx`, tests de consultas.

**Pasos:** agrupar por periodo, distrito y enfermedad; contar mascotas distintas; filtrar grupos con menos de cinco; ocultar drill-down individual; separar claramente demos y datos reales.

**Tests:** conteos 4 y 5 (solo 5 se muestra), duplicados de la misma mascota, registro no confirmado, veterinario no aprobado y periodo sin datos.

**Validación:** una muestra de consultas/fixture prueba que no hay forma de recuperar una ficha individual desde la vista pública.

### Fase 6: calidad, demostración y despliegue

#### Tarea 17: preparar datos sintéticos y guion

**Archivos:** `src/db/seed-demo.ts`, `docs/demo-script.md`.

**Pasos:** generar usuarios y mascotas claramente ficticios; crear reportes y casos agregados solo para el entorno de demo; evitar usar datos reales sin permiso.

**Validación:** limpieza/restauración repetible y banner “datos simulados” visible en las páginas correspondientes.

El guion prioriza el diferencial del pasaporte: el tutor conserva control, comparte solo vacunas/cuidados elegidos durante un plazo visible, el veterinario consulta en modo lectura y el tutor revoca el acceso. El QR de collar se muestra después como flujo distinto para reencuentro.

#### Tarea 18: pruebas de integración y end-to-end

**Archivos:** `tests/integration/*`, `tests/e2e/*`, configuración Playwright.

**Flujos MVP:** registro/login, crear mascota, registrar vacuna, emitir permiso de pasaporte con scopes y vencimiento, consultar como visitante, revocar permiso y comprobar denegación, emitir/revocar QR de collar sin acceso clínico y acceso no autorizado. **Solo si se implementan los módulos de extensión:** crear/cerrar reporte, sugerencia de coincidencia y panel con umbral de privacidad.

**Validación:** ejecutar `npm run lint`, `npm run typecheck`, `npm run test` y `npm run test:e2e`; documentar cualquier prueba que requiera servicios externos y mantener tests unitarios disponibles sin red.

#### Tarea 19: revisión de seguridad y accesibilidad

**Archivos:** checklist en `docs/release-checklist.md`; ajustes en páginas/formularios.

**Pasos:** revisar permisos por objeto, secretos, logs, rate limiting, QR, exposición de PII, contraste, labels, foco, navegación por teclado y mensajes de error. Probar pantallas y flujos completos en viewports de 375 px, 768 px y 1280 px (y comprobar que no se rompe a 320 px); corregir overflow, tablas y formularios; validar con navegador móvil real o emulación y teclado.

**Validación:** completar checklist manual en móvil/tablet/escritorio; probar permisos con cuentas de roles distintos; verificar que no hay scroll horizontal y que registro, login, carnet y compartir/revocar QR se completan en móvil.

#### Tarea 20: desplegar la demo

**Archivos:** instrucciones en `README.md`, variables de entorno de Vercel, configuración de migración/seed y generación de URL canónica para los QR.

**Pasos:** crear proyecto Neon de demo en una región AWS compatible con Neon Auth y credencial de mínimo privilegio; declarar `auth: true` en `neon.ts`, provisionar Auth y aplicar migraciones solo para el esquema de negocio; conectar el repositorio a Vercel y configurar variables para Production/Preview según corresponda, incluidas `NEON_AUTH_BASE_URL` y `NEON_AUTH_COOKIE_SECRET`. Añadir como trusted domains los orígenes HTTPS de la app que realmente se usarán y localhost para desarrollo. Definir `APP_URL` con el dominio HTTPS canónico de producción; generar los QR desde esa URL y nunca desde `localhost` ni desde un host de preview no estable. Desplegar y probar desde un celular usando datos móviles o una red distinta a la del equipo.

**Validación:** `/`, registro/login de Neon Auth y el flujo de compartir/revocar el pasaporte responden en HTTPS; escanear físicamente el QR desde un segundo dispositivo abre el dominio público correcto; revocar el permiso invalida el enlace. Verificar responsive desde móvil. Ninguna credencial aparece en el bundle o logs. Documentar límites actuales de Vercel y Neon y el procedimiento de respaldo/restauración.

---

## 8. Estrategia de pruebas

### Unitarias

- Validadores de mascotas, fechas, estados y coordenadas.
- Generación/hash/validación del token QR.
- Algoritmo explicable de sugerencias de coincidencia.
- Funciones de privacidad para selección y redacción de campos.

### Integración con PostgreSQL

- Migración desde cero y seed idempotente.
- Restricciones de FK, unicidad, `CHECK` y borrado/archivado.
- Consultas de autorización por propiedad y membresía de clínica.
- Agregación de casos con umbral mínimo, conteo distinto y estados permitidos.

### End-to-end

- Tutor crea mascota y carnet; visitante escanea QR.
- Tutor revoca QR; token anterior deja de funcionar.
- Reporte perdido se compara con hallazgo; ambas partes pueden confirmar o descartar.
- Panel público no permite inferir registros individuales.
- Usuario sin permisos no llega a datos privados cambiando IDs en URL o payload.
- Registro/login de Neon Auth, restauración de sesión y acceso a ruta protegida.
- Flujos principales probados en viewports móvil, tablet y escritorio; no hay overflow horizontal y las acciones clave siguen disponibles.

### Datos de prueba

- Usar nombres, teléfonos y ubicaciones ficticias; nunca copiar historias clínicas reales.
- Tener fixtures para cada rol y para umbral de agregación.
- Mantener una base o rama Neon de pruebas separada; no ejecutar suites destructivas contra producción.

---

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| La propuesta se percibe como una veterinaria genérica | Presentar el flujo diferencial: pasaporte portable, compartición temporal/selectiva/revocable y control del tutor; dejar reencuentro y estadísticas como módulos secundarios. |
| Un enlace del pasaporte se reenvía o queda accesible demasiado tiempo | Tokens aleatorios de alta entropía, scopes mínimos, vencimiento obligatorio, revocación inmediata, solo lectura y rate limiting. |
| El usuario confunde QR de collar con acceso clínico | Mantener rutas, tablas, permisos y copy diferenciados; verificar con tests que el QR de collar no consulta registros médicos. |
| Reportes falsos generan alarma | Moderación, fuente visible, umbral mínimo y lenguaje de “registros reportados”, nunca “brote confirmado” sin verificación profesional. |
| Exposición de datos del tutor/mascota mediante QR | Campos privados por defecto, opt-in explícito, token revocable y no mostrar historial clínico. |
| La residencia no representa el lugar de contagio | Etiquetar correctamente la métrica; no afirmar causalidad/ubicación de transmisión. |
| Algoritmo de coincidencia identifica una mascota equivocada | Solo sugerencias con explicación; confirmación humana; no biometría en el MVP. |
| Imágenes implican costo, moderación y riesgo de privacidad | No persistir fotos en el MVP; activar solo con proveedor y política revisados. |
| Mapas gratis tienen límites o disponibilidad variable | Mantener vista de lista alternativa y documentar atribución/política de tiles. |
| Alcance demasiado grande para una feria | Priorizar pasaporte y compartición temporal/selectiva; dejar QR de collar como complemento y reportes, campañas y panel preventivo como extensiones. |
| Datos ficticios se confunden con evidencia real | Banner y documentación persistentes; datos reales solo con consentimiento y validación veterinaria. |

---

## 10. Priorización para una entrega académica

### Imprescindible

1. Registro/login y autorización.
2. Pasaporte de salud con vacunas y atribución de quién registró cada dato.
3. Compartición temporal, selectiva, de solo lectura y revocable con una veterinaria.
4. QR de collar separado y con datos públicos mínimos opt-in.
5. Demo clara con datos sintéticos.
6. Tests de expiración/revocación, privacidad y autorización.

### Diferenciador que conviene completar si hay tiempo

7. Reporte de pérdida/encontrada.
8. Coincidencias por reglas y distrito.
9. Panel preventivo con umbral de privacidad.

### Extensiones futuras

- App instalable/PWA y funcionamiento offline limitado.
- Notificaciones opt-in cuando se acerque un recordatorio, con proveedor gratuito verificado o notificación local.
- Geografía oficial precargada y directorio validado por clínicas.
- Almacenamiento seguro de documentos y fotos.
- Auditoría clínica más completa y exportación consentida del carnet.
- RLS si el equipo puede probar rigurosamente el contexto de identidad y el pool de conexiones.

---

## 11. Checklist antes de la feria

- [ ] Se puede explicar el problema y la innovación en menos de un minuto.
- [ ] La aplicación funciona en celular y con conexión inestable en la sala.
- [ ] Existe una cuenta demo por rol y todas usan datos inventados.
- [ ] Se demuestra compartir el pasaporte con un QR/enlace temporal y revocarlo durante la presentación.
- [ ] El QR de collar se muestra como función separada y nunca abre el historial médico.
- [ ] El mapa tiene atribución y una vista alternativa en lista.
- [ ] No se muestran teléfonos, correos ni ubicaciones precisas sin consentimiento.
- [ ] El panel indica periodo, zona, fuente, umbral y limitaciones.
- [ ] Se prueba el camino feliz y al menos un acceso denegado en vivo.
- [ ] Hay video/capturas de respaldo si la red o Neon no está disponible.
- [ ] README explica instalación, variables, migraciones, seed, tests y límites de servicios gratuitos.
- [ ] No se afirma que la app diagnostica, certifica vacunas o emite alertas oficiales.
