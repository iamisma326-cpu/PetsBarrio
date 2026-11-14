import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [
    "/",
    "/share",
    "/qr",
    "/como-funciona",
    "/problema",
    "/proyecto",
    "/mascotas-perdidas",
    "/demo",
    // Boleta pública por enlace. La autorización es el token, no la sesión:
    // el tutor la abre desde WhatsApp y puede no tener cuenta.
    "/b",
    // Historial clínico por enlace (portal del tutor). Igual que la boleta, la
    // autorización es el token: el tutor lo abre desde WhatsApp sin cuenta.
    "/h",
    "/r",
    "/api/lost-found",
    "/api/clinics/directory",
    // Catálogo de especies y razas: datos de referencia, sin información personal.
    "/api/catalogs/pets",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|images/|favicon.ico).*)"],
};
