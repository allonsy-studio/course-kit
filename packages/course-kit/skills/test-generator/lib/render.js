/**
 * HTML to PDF with a headless browser.
 */
import { createRequire } from "node:module";
import { join } from "node:path";

/** Where Chrome usually sits, for when the browser's own download is missing or lags. */
const SYSTEM_CHROME = { darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" };

/**
 * Resolve a package from the course folder first, then `$COURSE_REPO`, then this kit, then `NODE_PATH`.
 * @param {string} name
 * @param {string} [from] a directory to try first
 * @returns {unknown} the module, or null
 */
export function load(name, from = process.cwd()) {
	const bases = [from, process.env.COURSE_REPO, import.meta.dirname, ...(process.env.NODE_PATH ?? "").split(":")].filter(Boolean);
	for (const base of bases) {
		try {
			return createRequire(join(base, "noop.js"))(name);
		} catch {
			/* try the next base */
		}
	}
	return null;
}

/**
 * Write `html` to a Letter-size PDF with a page-numbered footer.
 * @param {string} html
 * @param {string} pdfPath
 * @param {string} footer text before "page N of M"; empty on the student copy
 * @returns {Promise<void>}
 */
export async function renderPdf(html, pdfPath, footer = "") {
	const playwright = load("playwright");
	const puppeteer = playwright ? null : load("puppeteer");
	if (!playwright && !puppeteer) throw new Error("Install playwright or puppeteer (npm install playwright) to write PDFs, or set HTML_ONLY=1.");
	const launch = (opts) => (playwright ? playwright.chromium.launch(opts) : puppeteer.launch(opts));
	const executablePath = process.env.CHROME ?? SYSTEM_CHROME[process.platform];
	const browser = await launch().catch((error) => (executablePath ? launch({ executablePath }) : Promise.reject(error)));
	try {
		const page = await browser.newPage();
		// Lay out at the printable width, as print, so anything measured matches the PDF.
		const size = { width: 672, height: 1000 };
		await (page.setViewportSize ? page.setViewportSize(size) : page.setViewport(size));
		await page.emulateMedia?.({ media: "print" });
		await page.emulateMediaType?.("print");
		await page.setContent(html, { waitUntil: "load" });
		await page.pdf({
			path: pdfPath,
			format: "Letter",
			printBackground: true,
			displayHeaderFooter: true,
			headerTemplate: "<span></span>",
			footerTemplate: `<div style="width:100%;text-align:center;font-family:Carlito,Calibri,sans-serif;font-size:9.5pt;color:#555;">${footer}page <span class="pageNumber"></span> of <span class="totalPages"></span></div>`,
			margin: { top: "0.7in", right: "0.75in", bottom: "0.8in", left: "0.75in" },
		});
	} finally {
		await browser.close();
	}
}
