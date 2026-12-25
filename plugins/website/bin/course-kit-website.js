#!/usr/bin/env node
/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { parseArgs } from "node:util";
import { setUpWebsite } from "../lib/setup.js";

const HELP = `Usage: course-kit-website <course folder>

Sets up a student website in a course folder: the sample pages and data files, an Eleventy
config and a package.json. Makes the folder when it isn't there. Never writes over a file.
In a course-kit workspace, it also turns the student website on.`;

try {
	const { values, positionals } = parseArgs({ options: { help: { type: "boolean", short: "h" } }, allowPositionals: true });
	if (values.help) console.log(HELP);
	else if (positionals.length !== 1) {
		console.error(HELP);
		process.exitCode = 2;
	} else {
		const { dir, written, kept, workspace } = await setUpWebsite(positionals[0]);
		console.log(`Wrote ${written.length} files in ${dir}.`);
		if (kept.length) console.log(`Left as they were: ${kept.join(", ")}.`);
		if (workspace) console.log("The student website is on for this workspace.");
		console.log(`\nNext, in ${dir}:\n  npm install\n  npm start\n\nThe site shows a sample course. Edit the files in _data/ and content/ to make it yours.`);
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
