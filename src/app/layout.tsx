import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "VetBarrio — La salud de tu mascota, siempre contigo",
    template: "%s | VetBarrio",
  },
  description:
    "Pasaporte digital de salud para mascotas. Comparte vacunas y cuidados con su veterinaria de forma temporal y segura.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
