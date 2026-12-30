/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "vitest";

import { PDF_MARGIN } from "../lib/pdf.js";
import { packageRoot } from "../lib/paths.js";
import { checkPdf } from "../scripts/check-pdf.js";
import { child, decls } from "./css-rules.js";

const print = child(postcss.parse(fs.readFileSync(path.join(packageRoot, "assets", "styles", "print.css"), "utf8")), "@media print");

test("print.css's @page margins are the PDF's margins, so the page footer sits in the margin and never over the text", () => {
	expect(decls(child(print, "@page")).margin, "top, sides, bottom (the left matches the right)").toBe(`${PDF_MARGIN.top} ${PDF_MARGIN.right} ${PDF_MARGIN.bottom}`);
	expect(PDF_MARGIN.left).toBe(PDF_MARGIN.right);
});

test("print lifts the reading measure and prints headings in the hosted text face", () => {
	const root = decls(child(print, ":root"));
	expect(root["--measure"], "the 68ch cap would narrow every paragraph on paper").toBe("none");
	expect(root["--display-font"], "the display serif stack is not hosted, so its fallback differs by machine").toBe("var(--sans-font)");
});

const hasTool = (command, args) => {
	try {
		execFileSync(command, args, { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
};

test("the starter's syllabus PDF has no text over the footer and stays within its page bound", async ({ skip }) => {
	let puppeteer;
	try {
		({ default: puppeteer } = await import("puppeteer"));
	} catch {
		skip("puppeteer is not installed");
	}
	skip(!hasTool("pdftotext", ["-v"]), "pdftotext (poppler) is not installed");
	const { default: Eleventy } = await import("@11ty/eleventy");
	const cwd = process.cwd();
	process.chdir(path.join(packageRoot, "examples", "starter"));
	try {
		process.env.BUILD_PDF = "1";
		const eleventy = new Eleventy("content", "public", { configPath: "eleventy.config.js", quietMode: true });
		await eleventy.write();
		const { pages, problems } = checkPdf(path.join("public", "resources", "syllabus.pdf"), { maxPages: 3 });
		expect(problems).toStrictEqual([]);
		expect(pages >= 1).toBeTruthy();
	} finally {
		delete process.env.BUILD_PDF;
		process.chdir(cwd);
	}
	void puppeteer;
});
