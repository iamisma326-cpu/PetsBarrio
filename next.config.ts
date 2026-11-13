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
  // Chromium vive fuera del bundle. Si el empaquetador lo reubica, su binario
  // deja de estar en la ruta que espera y la generación de PDF falla en
  // producción con "the input directory does not exist".
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Vercel no copia `node_modules` completo a la función: solo lo que el
  // rastreo detecta como importado. El binario de Chromium se lee en tiempo
  // de ejecución y no aparece en ningún `import`, así que hay que declararlo
  // a mano o la función arranca sin el ejecutable.
  outputFileTracingIncludes: {
    "/b/[token]": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
};

export default nextConfig;
