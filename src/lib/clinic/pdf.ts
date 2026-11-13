import "server-only";

/**
 * Generación de PDF en el servidor con Chromium headless.
 *
 * Se elige Chromium y no una librería de PDF porque la boleta ya existe como
 * HTML y así el PDF es exactamente lo que se revisó en pantalla. Redibujarla
 * con `pdf-lib` sería un segundo diseño que se desincroniza del primero.
 *
 * En Vercel no cabe un Chrome completo (límite de 250 MB por función), así
 * que se usa `@sparticuz/chromium`, una build comprimida para Lambda. En
 * local se usa el Chrome de la máquina para no descargar nada.
 */

export type PdfOptions = {
  html: string;
  /** Tamaño de hoja; A4 es el único que usan los documentos de la clínica. */
  format?: "A4";
};

async function launchBrowser() {
  const puppeteer = await import("puppeteer-core");

  // `VERCEL_ENV` solo existe en Vercel. Fuera de ahí se usa el Chrome local,
  // que ya está instalado en el equipo de desarrollo.
  if (!process.env.VERCEL_ENV) {
    const executablePath = process.env.CHROME_PATH ?? "/usr/bin/google-chrome-stable";
    return puppeteer.default.launch({
      executablePath,
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
  }

  const { default: chromium } = await import("@sparticuz/chromium");
  return puppeteer.default.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
  });
}

/**
 * Convierte HTML en PDF.
 *
 * El navegador se cierra siempre: una instancia de Chromium que queda viva
 * en una función serverless consume memoria hasta que la plataforma la mata,
 * y el siguiente request arranca con menos margen.
 */
export async function renderPdf({ html, format = "A4" }: PdfOptions): Promise<Uint8Array> {
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    // `setContent` y no `goto`: el HTML viene de la misma app, no hace falta
    // pedirlo por red ni exponer una ruta pública intermedia.
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format,
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "12mm", right: "12mm", bottom: "12mm", left: "12mm" },
    });
    return pdf;
  } finally {
    await browser.close();
  }
}
