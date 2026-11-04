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
    "/api/lost-found",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|images/|favicon.ico).*)"],
};
