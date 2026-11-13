import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Chromium vive fuera del bundle para que el empaquetador no lo reubique.
  // Se usa `chromium-min`: trae solo el código, porque el binario de 67 MB se
  // descarga a /tmp en tiempo de ejecución y así nunca compite con el límite
  // de 250 MB por función.
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium-min"],
};

export default nextConfig;
