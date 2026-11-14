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
    // Página comercial del SaaS. La abre alguien que todavía no tiene cuenta:
    // si pidiera sesión, ningún cliente potencial llegaría a la oferta.
    "/para-clinicas",
    // Página de contacto: la abre cualquiera antes de tener cuenta.
    "/contacto",
    // Formulario de solicitud de acceso. Es público por definición: lo usa
    // gente que aún no se ha registrado.
    "/api/clinic-requests",
    // Guardar el perfil justo después de registrarse. El proxy redirigía aquí
    // al login, y un preflight redirigido rompe CORS: el navegador ve un error
    // de red en vez del 401 real. La ruta ya comprueba la sesión.
    "/api/profile",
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
