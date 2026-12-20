/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

import { COPY_DEFAULTS } from "../lib/copy.js";
import { packageRoot } from "../lib/paths.js";
import { PEOPLE, renderInstructor } from "./instructor-render.js";

/** The scope class WebC derives from the component's style: it changes with any CSS edit, so it is not part of the markup being compared. */
const unscoped = (html) => html.replace(/ class="w[a-z0-9-]{7,9}"/, "");

/**
 * The `<section>` alone: the style and script a bare render appends are the component's CSS and JS, which a site gets in its bundles. A nested
 * component's `<style>` lands inside the section in a bare render for the same reason, so it is dropped, with the blank lines it leaves.
 */
const markup = (html) => /<section[\s\S]*<\/section>/.exec(html)[0].replace(/<style>[\s\S]*?<\/style>/g, "").replace(/\n\s*\n/g, "\n");

test("with contact links off, the instructor renders the markup it always has", async () => {
	// Captured from the 0.1.1 component. A change to the off output is a breaking change for every site: regenerate this file only on purpose.
	const golden = JSON.parse(fs.readFileSync(path.join(packageRoot, "test", "fixtures", "instructor-rows.json"), "utf8"));
	for (const [name, person] of Object.entries(PEOPLE)) {
		expect(markup(unscoped(await renderInstructor(person))), `${name}: default variant`).toBe(markup(golden[name]));
		expect(markup(unscoped(await renderInstructor(person, '@variant="card"'))), `${name}: card variant`).toBe(markup(golden[`${name}-card`]));
	}
});

test("naming the default, `rows`, is the same as saying nothing", async () => {
	const plain = await renderInstructor(PEOPLE.all);
	expect(await renderInstructor({ ...PEOPLE.all, contactLinks: "rows" })).toBe(plain);
	expect(await renderInstructor(PEOPLE.all, '@contact-links="rows"')).toBe(plain);
});

test("contactLinks icons turns the facts rows into icon links that follow the facts", async () => {
	const html = markup(await renderInstructor({ ...PEOPLE.all, contactLinks: "icons" }));
	expect(html).toMatch(/<ul[^>]*class="links"/);
	expect((html.match(/class="icon-link"/g) ?? []).length).toBe(3);
	const facts = html.slice(html.indexOf('<dl class="facts">'), html.indexOf("</dl>"));
	expect(facts, "no contact row is left in the facts").not.toMatch(/data-email|href=|Message|Blog|Email/);
	expect(html.indexOf("</dl>") < html.indexOf('class="links"'), "the links come after the facts, so print reads the facts first").toBeTruthy();
});

test("the tag's contact-links attribute wins over the data, in either direction", async () => {
	expect(await renderInstructor(PEOPLE.all, '@contact-links="icons"')).toMatch(/class="icon-link"/);
	expect(await renderInstructor({ ...PEOPLE.all, contactLinks: "icons" }, '@contact-links="rows"')).not.toMatch(/class="icon-link"/);
});

test("each icon link has a name from the copy layer, a decorative svg with a size and no fill, and the text print shows", async () => {
	const html = markup(await renderInstructor(PEOPLE.all, '@contact-links="icons"'));
	const links = [...html.matchAll(/<a [^>]*class="icon-link"[^>]*>[\s\S]*?<\/a>/g)].map((match) => match[0]);
	expect(links.length).toBe(3);
	const [email, message, blog] = links;
	expect(email).toMatch(new RegExp(`aria-label="${COPY_DEFAULTS.instructor.email}"`));
	expect(message).toMatch(new RegExp(`aria-label="${COPY_DEFAULTS.instructor.sendMeAMessage}"`));
	expect(blog).toMatch(new RegExp(`aria-label="${COPY_DEFAULTS.instructor.blog}"`));
	expect(blog).toMatch(/title="Blog: sam\.example\.edu\/blog"/);
	expect(blog).toMatch(/<span class="link-text">sam\.example\.edu\/blog<\/span>|class="link-text">sam\.example\.edu\/blog</);
	expect(message).toMatch(/class="link-text">Send me a message</);
	for (const link of links) {
		const svg = /<svg[^>]*>/.exec(link)[0];
		for (const attribute of ['aria-hidden="true"', 'width="24"', 'height="24"', 'fill="none"', 'focusable="false"']) expect(svg.includes(attribute), `${attribute} on ${svg}`).toBeTruthy();
	}
});

test("the email stays encoded in icon mode: no address in the markup, the decoder's slot beside the icon", async () => {
	const html = await renderInstructor({ ...PEOPLE.all, contactLinks: "icons" });
	expect(!html.includes("sam.example@example.edu")).toBeTruthy();
	expect(html.includes(`data-email="${Buffer.from("sam.example@example.edu").toString("base64")}"`)).toBeTruthy();
	expect(html).toMatch(/<span[^>]*data-email-text[^>]*><\/span>/);
});

test("each contact method renders alone, and the message link is screen-only beside an address", async () => {
	const only = async (person) => markup(await renderInstructor(person, '@contact-links="icons"'));
	const email = await only({ ...PEOPLE.email });
	expect((email.match(/class="icon-link"/g) ?? []).length).toBe(1);
	const message = await only({ ...PEOPLE.email, email: undefined, contact: "/contact/" });
	expect((message.match(/class="icon-link"/g) ?? []).length).toBe(1);
	expect(message, "with no address the message link prints too").not.toMatch(/screen-only/);
	const blog = await only({ ...PEOPLE.email, email: undefined, blog: "https://sam.example.edu" });
	expect(blog).toMatch(/class="link-text">sam\.example\.edu</);
	expect(await only(PEOPLE.all)).toMatch(/<li class="screen-only">\s*<a href="\/contact\/"/);
	expect(await only({ name: "A", office: "B", hours: ["C"] }), "no contact method, no list").not.toMatch(/class="links"/);
});

test("the card variant ignores the setting", async () => {
	expect(unscoped(await renderInstructor({ ...PEOPLE.all, contactLinks: "icons" }, '@variant="card"'))).toBe(unscoped(await renderInstructor(PEOPLE.all, '@variant="card"')));
});

test("instructor.json accepts contactLinks rows or icons and nothing else", () => {
	const schema = JSON.parse(fs.readFileSync(path.join(packageRoot, "schemas", "instructor.schema.json"), "utf8"));
	const ajv = addFormats(new Ajv2020({ allErrors: true, strict: false }));
	const validate = ajv.compile(schema);
	const base = { name: "A", office: "B", hours: ["C"], email: "a@example.edu" };
	expect(validate(base)).toBeTruthy();
	expect(validate({ ...base, contactLinks: "icons" })).toBeTruthy();
	expect(validate({ ...base, contactLinks: "rows" })).toBeTruthy();
	expect(!validate({ ...base, contactLinks: "buttons" })).toBeTruthy();
	expect(!validate({ ...base, contactLinks: true })).toBeTruthy();
});

const BOOKING = { url: "https://calendar.example.edu/appointments/sam" };

test("with no booking the panel has no button, whatever the variant or contact links", async () => {
	for (const attrs of ["", '@variant="card"', '@contact-links="icons"']) {
		const html = markup(await renderInstructor(PEOPLE.all, attrs));
		expect(html, attrs).not.toMatch(/book-appointment|class="button"/);
	}
	expect(markup(await renderInstructor({ ...PEOPLE.all, booking: {} })), "a booking with no url shows nothing").not.toMatch(/class="button"/);
});

test("a booking is a button with the default words, in the default panel, the icon panel and the card", async () => {
	for (const attrs of ["", '@contact-links="icons"', '@variant="card"']) {
		const html = markup(await renderInstructor({ ...PEOPLE.all, booking: BOOKING }, attrs));
		expect((html.match(/class="button"/g) ?? []).length, `${attrs}: one button`).toBe(1);
		expect(html, attrs).toMatch(new RegExp(`<a href="${BOOKING.url}" class="button">${COPY_DEFAULTS.instructor.bookAnAppointment}</a>`));
	}
});

test("the booking label overrides the default words", async () => {
	const html = markup(await renderInstructor({ ...PEOPLE.all, booking: { ...BOOKING, label: "Meet with me" } }));
	expect(html).toMatch(/href="[^"]+" class="button">Meet with me<\/a>/);
	expect(html).not.toMatch(/Book an appointment/);
});

test("the button is the last thing in the panel: after the note, and after the icon links", async () => {
	const person = { ...PEOPLE.all, booking: BOOKING };
	const rows = markup(await renderInstructor(person));
	expect(rows.indexOf('class="muted note"') < rows.indexOf('class="button"'), "after the note").toBeTruthy();
	const icons = markup(await renderInstructor(person, '@contact-links="icons"'));
	expect(icons.indexOf('class="muted note"') < icons.indexOf('class="button"'), "after the note").toBeTruthy();
	expect(icons.lastIndexOf("icon-link") < icons.indexOf('class="button"'), "after the icon links").toBeTruthy();
	const card = markup(await renderInstructor(person, '@variant="card"'));
	expect(card.indexOf('class="muted note"') < card.indexOf('class="button"'), "after the card's note").toBeTruthy();
});

test("the booking button stays a text link when the contact links are icons, and keeps its own line in the panel's flex row", async () => {
	const html = markup(await renderInstructor({ ...PEOPLE.all, booking: BOOKING }, '@contact-links="icons"'));
	expect(/<a [^>]*button[^>]*>[\s\S]*?<\/a>/.exec(html)[0]).not.toMatch(/<svg/);
	const css = fs.readFileSync(path.join(packageRoot, "components", "site", "book-appointment.webc"), "utf8").replace(/\s+/g, " ");
	expect(css, "the last line of the wrapping flex column, after the note at 3").toMatch(/:host \{ display: flex; justify-content: flex-start; flex: 1 1 100%; order: 4;/);
	expect(css).toMatch(/@media print \{ display: block;/);
});

test("instructor.json accepts a booking with a url and an optional label", () => {
	const schema = JSON.parse(fs.readFileSync(path.join(packageRoot, "schemas", "instructor.schema.json"), "utf8"));
	const validate = addFormats(new Ajv2020({ allErrors: true, strict: false })).compile(schema);
	const base = { name: "A", office: "B", hours: ["C"], email: "a@example.edu" };
	expect(validate({ ...base, booking: BOOKING })).toBeTruthy();
	expect(validate({ ...base, booking: { ...BOOKING, label: "Book a time" } })).toBeTruthy();
	expect(!validate({ ...base, booking: {} }), "a url is required").toBeTruthy();
	expect(!validate({ ...base, booking: { url: "not a url" } })).toBeTruthy();
	expect(!validate({ ...base, booking: { ...BOOKING, label: "" } })).toBeTruthy();
	expect(!validate({ ...base, booking: { ...BOOKING, color: "red" } })).toBeTruthy();
	expect(!validate({ ...base, booking: "https://calendar.example.edu" })).toBeTruthy();
});
