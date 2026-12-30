/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import path from "node:path";
import { expect, test } from "vitest";

import { WebC } from "@11ty/webc";

import { packageRoot } from "../lib/paths.js";

/** Stands in for Eleventy's `url` filter, a function whose source would print if it reached the markup. */
function url(...args) {
	return args.join("");
}

/** Render a page's markup with a `url` helper registered, as Eleventy registers its `url` filter. */
async function render(markup, data = {}) {
	const page = new WebC();
	page.defineComponents(path.join(packageRoot, "components", "ui", "download-button.webc"));
	page.setHelper("url", url);
	page.setContent(markup);
	return (await page.compile({ data })).html;
}

const link = (html) => /<a [^>]*>/.exec(html)?.[0];

test("download-button takes the file as url, from a literal or from page data, in a slot or not, and never prints the url filter", async () => {
	const data = { demo: { download: "/demo/cascade/cascade.html" } };
	for (const markup of [
		'<download-button @url="/a.zip">Get</download-button>',
		'<download-button :@url="$data.demo.download">Get</download-button>',
		'<download-button slot="actions" :@url="$data.demo.download" @text="\'Get\'"></download-button>',
	]) {
		const html = await render(markup, data);
		expect(link(html), markup).toMatch(/href="(\/a\.zip|\/demo\/cascade\/cascade\.html)" download/);
		expect(html, markup).not.toMatch(/function\b/);
	}
});

test("download-button shows nothing when there is no file, rather than a link to nowhere or to the url filter", async () => {
	for (const markup of ["<download-button>Get</download-button>", '<download-button :@url="$data.demo.missing">Get</download-button>']) {
		const html = await render(markup, { demo: {} });
		expect(html, markup).not.toMatch(/<a\b/);
		expect(html, markup).not.toMatch(/function\b/);
	}
});
