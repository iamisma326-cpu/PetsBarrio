import "server-only";

/**
 * Generación de PDF en el servidor con Chromium headless.
 *
 * Se elige Chromium y no una librería de PDF porque la boleta ya existe como
 * HTML y así el PDF es exactamente lo que se revisó en pantalla. Redibujarla
 * con `pdf-lib` sería un segundo diseño que se desincroniza del primero.
 *
 * En Vercel no cabe un Chrome completo (límite de 250 MB por función), así
 * que se usa `@sparticuz/chromium-min`, que no trae el binario dentro: lo
 * descarga a `/tmp` desde un release. Esa variante evita el problema del
 * empaquetado, porque el archivo de 67 MB nunca tiene que sobrevivir al
 * rastreo de dependencias ni al límite de tamaño de la función.
 *
 * En local se usa el Chrome de la máquina para no descargar nada.
 */

/**
 * Binario de Chromium para entornos serverless.
 *
 * Debe coincidir con la versión instalada de `@sparticuz/chromium-min`: un
 * pack de otra versión puede no arrancar contra el `puppeteer-core` actual.
 */
const CHROMIUM_PACK_URL =
  "https://github.com/Sparticuz/chromium/releases/download/v153.0.0/chromium-v153.0.0-pack.x64.tar";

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

  const { default: chromium } = await import("@sparticuz/chromium-min");
  return puppeteer.default.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(CHROMIUM_PACK_URL),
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
