/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import { markdown } from "../lib/markdown.js";

/** A render env for a page, as Eleventy supplies it. */
const page = (inputPath = "./content/guide.md", extra = {}) => ({ page: { inputPath }, ...extra });

test("a language fence renders as a code-block figure with its label, file name and line numbers", () => {
	const html = markdown.render('```js title="tag-filter.js"\nconst a = 1;\nconst b = 2;\n```\n', page());
	expect(html).toMatch(/^<figure class="code-block" data-edge="js" data-line-numbers style="--line-digits: 1">/);
	expect(html).toMatch(/<span class="code-block-lang">JavaScript<\/span><span class="code-block-file">tag-filter\.js<\/span>/);
	expect(html).toMatch(/<pre class="language-js"/);
});

test("the number column is as wide as the last line's number", () => {
	const digits = (count) => /--line-digits: (\d+)/.exec(markdown.render(`\`\`\`js\n${"x;\n".repeat(count)}\`\`\`\n`, page()))?.[1];
	expect([2, 9, 10, 120].map(digits)).toStrictEqual(["1", "1", "2", "3"]);
});

test("markdown escapes text fences instead of passing them through as HTML", () => {
	const html = markdown.render("```text\n<b>x</b>\n```");
	expect(html.includes("&lt;b&gt;")).toBeTruthy();
	expect(!html.includes("<b>x</b>")).toBeTruthy();
});

test("a one-line or terminal fence gets no line numbers; an unknown language shows its name in capitals", () => {
	expect(markdown.render("```css\na { color: red; }\n```\n", page())).not.toMatch(/data-line-numbers/);
	expect(markdown.render("```sh\n$ yarn\n$ yarn build\n```\n", page())).not.toMatch(/data-line-numbers/);
	expect(markdown.render("```sh\n$ yarn\n```\n", page())).toMatch(/data-edge="shell"/);
	expect(markdown.render("```rust\nfn main() {}\n```\n", page())).toMatch(/data-edge="neutral".*code-block-lang">RUST</s);
});

test("a terminal fence is labelled Terminal and a fence with no language is labelled Code", () => {
	expect(markdown.render("```bash\n$ yarn\n```\n", page())).toMatch(/code-block-lang">Terminal</);
	const plain = markdown.render("```\nplain\nlines\n```\n", page());
	expect(plain).toMatch(/data-edge="neutral"/);
	expect(plain).toMatch(/code-block-lang">Code</);
	expect(plain).not.toMatch(/data-line-numbers/);
});

test("every fence carries a data-edge, from the language family", () => {
	const edge = (language) => /data-edge="(\w+)"/.exec(markdown.render(`\`\`\`${language}\nx\n\`\`\`\n`, page()))?.[1];
	expect(["scss", "jsx", "svg", "php", "zsh", "yaml"].map(edge)).toStrictEqual(["css", "js", "html", "html", "shell", "neutral"]);
});

test("a fence stays bare outside a page, in a slide, in a deck and on a notes sheet", () => {
	const fence = "```js\nconst a = 1;\n```\n";
	expect(markdown.render(fence), "no page").not.toMatch(/code-block/);
	expect(markdown.render(fence, { page: { inputPath: "" } }), "an empty input path").not.toMatch(/code-block/);
	expect(markdown.render(fence, page("./content/slides/week-1-day-1.md")), "under /slides/").not.toMatch(/code-block/);
	expect(markdown.render(fence, page("./content/guide.md", { layout: "deck" })), "layout deck").not.toMatch(/code-block/);
	expect(markdown.render(fence, page("./content/guide.md", { notesSheet: {} })), "a notes sheet").not.toMatch(/code-block/);
	expect(markdown.render(">>> slide\n\n```js\nconst a = 1;\n```\n\n>>>\n", page()), "inside a slide container").not.toMatch(/code-block/);
});
