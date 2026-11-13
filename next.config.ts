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
  // Chromium vive fuera del bundle. Si empaquetador lo reubica, su binario
  // deja de estar en la ruta que espera y la generación de PDF falla en
  // producción con "the input directory does not exist".
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
};

export default nextConfig;
