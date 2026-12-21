/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, expect, test } from "vitest";

import { affectedPages, listPages, normalize, selectPages } from "../website/lib/affected-pages.js";

const temp = mkdtempSync(join(tmpdir(), "affected-pages-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

let count = 0;
/** Writes `files` (path -> text or bytes) under a new directory. */
const fixture = (files) => {
	const dir = join(temp, String(count++));
	for (const [path, data] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), data);
	}
	return dir;
};

const page = (body = "") => `<!doctype html><html><head></head><body>${body}</body></html>`;

/** A landing site with two pages, and a component preview with three, built under `components/`. */
const BASE = {
	"index.html": page("<p>Home</p>"),
	"about/index.html": page("<p>About</p>"),
	"assets/site.css": "a{}",
	"components/index.html": page("<p>Index</p>"),
	"components/frames/a/index.html": page("<p>One</p>"),
	"components/frames/b/index.html": page("<p>Two</p>"),
	"components/styles/base.css": "b{}",
	"components/fonts/f.woff2": Buffer.from([1, 2, 3]),
};
const PREVIEW = ["/components/", "/components/frames/a/", "/components/frames/b/"];
const LANDING = ["/", "/about/"];

/** The pages affected by building `change` on top of BASE. */
const affected = (change) => {
	const head = { ...BASE, ...change };
	for (const [path, data] of Object.entries(head)) if (data === null) delete head[path];
	const headDir = fixture(head);
	return affectedPages({ headDir, baseDir: fixture(BASE), pages: listPages(headDir) });
};

test("listPages lists every built page, sorted", () => {
	expect(listPages(fixture(BASE))).toStrictEqual(["/", "/about/", ...PREVIEW]);
	expect(listPages(fixture({ "404.html": page(), "a/b/index.html": page(), "a/b/data.json": "{}" }))).toStrictEqual(["/404.html", "/a/b/"]);
});

test("identical builds affect no page", () => {
	expect(affected({})).toStrictEqual([]);
});

test("a changed HTML file affects only its page", () => {
	expect(affected({ "components/frames/a/index.html": page("<p>Changed</p>") })).toStrictEqual(["/components/frames/a/"]);
	expect(affected({ "about/index.html": page("<p>Changed</p>") })).toStrictEqual(["/about/"]);
	expect(affected({ "components/frames/b/index.html": page("<p>Changed</p>"), "index.html": page("<p>Changed</p>") })).toStrictEqual(["/", "/components/frames/b/"]);
});

test("a changed asset affects every page of its site, and no page of the other", () => {
	expect(affected({ "assets/site.css": "a{color:red}" })).toStrictEqual(LANDING);
	expect(affected({ "components/styles/base.css": "b{color:red}" })).toStrictEqual(PREVIEW);
	expect(affected({ "components/fonts/f.woff2": Buffer.from([1, 2, 4]) }), "a binary file counts, byte for byte").toStrictEqual(PREVIEW);
	expect(affected({ "assets/site.css": "a{color:red}", "components/frames/a/index.html": page("<p>Changed</p>") }), "an asset and a page together").toStrictEqual([...LANDING, "/components/frames/a/"]);
});

test("a new page, a new asset and a removed asset count; a removed page has nothing to test", () => {
	expect(affected({ "new/index.html": page() })).toStrictEqual(["/new/"]);
	expect(affected({ "assets/new.png": Buffer.from([9]) })).toStrictEqual(LANDING);
	expect(affected({ "components/styles/base.css": null })).toStrictEqual(PREVIEW);
	expect(affected({ "about/index.html": null })).toStrictEqual([]);
});

test("normalize renumbers only the WebC uids a page defines in an id, and drops inline source maps", () => {
	expect(normalize('<p id="a-webc-aB_1z">x</p><a for="a-webc-aB_1z" data-x="b-webc-Zz9-0"></a><i id="b-webc-Zz9-0-copy"></i>')).toBe('<p id="a-webc-0">x</p><a for="a-webc-0" data-x="b-webc-1"></a><i id="b-webc-1-copy"></i>');
	expect(normalize('<p id="webc-aaaaa"></p><a for="webc-aaaaa">'), "a broken reference still differs").not.toBe(normalize('<p id="webc-aaaaa"></p><a for="webc-bbbbb">'));
	expect(normalize("<p>webc-alpha</p>"), "text that only looks like a uid still differs").not.toBe(normalize("<p>webc-gamma</p>"));
	expect(normalize("<p>@allons-y/webc-patterns</p>")).toBe("<p>@allons-y/webc-patterns</p>");
	expect(normalize("a{}\n/*# sourceMappingURL=data:application/json;base64,QUJD */")).toBe("a{}\n");
	expect(normalize("x();\n//# sourceMappingURL=data:application/json;base64,QUJD")).toBe("x();\n");
});

test("two builds of the same source differ only by random ids and source maps, so no page is affected", () => {
	const markup = (uid, map) => page(`<style>a{}/*# sourceMappingURL=data:application/json;base64,${map} */</style><nav aria-labelledby="x-webc-${uid}"><span id="x-webc-${uid}"></span></nav>`);
	const headDir = fixture({ ...BASE, "index.html": markup("Q9-kd", "WFla"), "assets/site.css": "a{}\n/*# sourceMappingURL=data:application/json;base64,WFla */" });
	const baseDir = fixture({ ...BASE, "index.html": markup("aB_1z", "QUJD"), "assets/site.css": "a{}\n/*# sourceMappingURL=data:application/json;base64,QUJD */" });
	expect(affectedPages({ headDir, baseDir, pages: listPages(headDir) })).toStrictEqual([]);
});

test("selectPages tests every page off a pull request, when forced, outside content, and when it cannot compare", () => {
	const headDir = fixture(BASE);
	const baseDir = fixture(BASE);
	const select = (env) => selectPages({ headDir, env });
	const every = (reason) => ({ pages: ["/", "/about/", ...PREVIEW], total: 5, reason: `every page (5): ${reason}` });
	const notPullRequest = "not compared with a base build (not a pull request)";

	expect(select({})).toStrictEqual(every(notPullRequest));
	expect(select({ AUDIT_OUTSIDE_COUNT: "0" })).toStrictEqual(every(notPullRequest));
	expect(select({ AUDIT_ALL_PAGES: "1", AUDIT_OUTSIDE_COUNT: "0", AUDIT_BASE_DIR: baseDir })).toStrictEqual(every("AUDIT_ALL_PAGES is set"));
	expect(select({ AUDIT_ALL_PAGES: "0", AUDIT_OUTSIDE_COUNT: "0", AUDIT_BASE_DIR: baseDir }).reason).toBe("0 affected pages of 5");

	// Only an explicit "0" outside the content paths allows a comparison.
	expect(select({ AUDIT_OUTSIDE_COUNT: "1", AUDIT_BASE_DIR: baseDir })).toStrictEqual(every("1 changed file is outside the content paths"));
	expect(select({ AUDIT_OUTSIDE_COUNT: "7", AUDIT_BASE_DIR: baseDir })).toStrictEqual(every("7 changed files are outside the content paths"));
	expect(select({ AUDIT_OUTSIDE_COUNT: "", AUDIT_BASE_DIR: baseDir })).toStrictEqual(every("the changed files were not checked"));
	expect(select({ AUDIT_BASE_DIR: baseDir })).toStrictEqual(every("the changed files were not checked"));
	expect(select({ AUDIT_OUTSIDE_COUNT: "00", AUDIT_BASE_DIR: baseDir })).toStrictEqual(every("00 changed files are outside the content paths"));

	expect(select({ AUDIT_OUTSIDE_COUNT: "0", AUDIT_BASE_DIR: join(baseDir, "missing") })).toStrictEqual(every("the base build is missing"));
});

test("selectPages tests only the affected pages when every change is content and the base is built", () => {
	const baseDir = fixture(BASE);
	const select = (change) => selectPages({ headDir: fixture({ ...BASE, ...change }), env: { AUDIT_OUTSIDE_COUNT: "0", AUDIT_BASE_DIR: baseDir } });

	expect(select({ "components/frames/a/index.html": page("<p>Changed</p>") })).toStrictEqual({ pages: ["/components/frames/a/"], total: 5, reason: "1 affected page of 5" });
	expect(select({ "assets/site.css": "a{color:red}" })).toStrictEqual({ pages: LANDING, total: 5, reason: "2 affected pages of 5" });
	expect(select({})).toStrictEqual({ pages: [], total: 5, reason: "0 affected pages of 5" });
});
