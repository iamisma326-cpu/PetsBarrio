# VetBarrio

VetBarrio es un prototipo responsive de pasaporte digital de salud para mascotas. El tutor registra vacunas y puede compartir una selección mediante un enlace/QR temporal, de solo lectura y revocable.

## Stack

- Next.js App Router, TypeScript y Tailwind CSS.
- Neon Postgres con Drizzle ORM y Neon Auth (Managed Better Auth).
- Neon Object Storage privado para fotos de mascotas.
- Neon Functions para el endpoint de servicio y Neon Realtime para mantener actualizada la lista de mascotas.
- Vercel como destino de hosting previsto.

## Requisitos

- Node.js compatible con la versión de Next.js fijada en `package.json`.
- Acceso a la rama Neon de desarrollo.
- Variables de Neon en `.env.local` (no subir este archivo al repositorio).

## Desarrollo local

```bash
npm install
npm run dev
```

Para configurar una conexión nueva, copia `.env.example` a `.env.local` y completa los valores mediante Neon CLI. No compartas ni confirmes los valores secretos en salidas de terminal.

## Esquema y datos de catálogo

Las migraciones se generan con el esquema de Drizzle y se ejecutan contra la conexión directa/no pooled de la rama de desarrollo:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

No ejecutar migraciones de desarrollo contra la rama `production`. Neon Auth administra sus propias tablas bajo `neon_auth`; Drizzle solo administra el esquema de la aplicación.

## Verificación

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

El despliegue de feria debe probar el registro/inicio de sesión, la creación de una mascota, su historial, un enlace/QR compartido y su revocación desde un segundo dispositivo. Probar también en móvil, tablet y escritorio.

## Privacidad y límites del prototipo

- Quien tenga el enlace bearer de un pasaporte puede verlo hasta su expiración o revocación; no acredita la identidad de una clínica.
- El QR de collar, si se activa, es independiente y no abre el historial médico.
- Los datos registrados por el tutor no se presentan como verificados por veterinaria.
- VetBarrio no diagnostica ni reemplaza la atención profesional.
- Las cuotas de Neon y Vercel dependen de sus términos vigentes; revisar límites antes de presentar la app públicamente.
