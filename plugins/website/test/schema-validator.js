/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import Ajv from "ajv";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

import { packageRoot } from "../lib/paths.js";

/**
 * A shipped schema, parsed: the site's own, else the course data schema core ships.
 * @param {string} name file name without `.schema.json`, such as `instructor`
 */
export const readSchema = (name) => {
	const own = path.join(packageRoot, "schemas", `${name}.schema.json`);
	const file = fs.existsSync(own) ? own : createRequire(import.meta.url).resolve(`@allons-y/course-kit/schemas/${name}.schema.json`);
	return JSON.parse(fs.readFileSync(file, "utf8"));
};

/**
 * An Ajv instance with formats for the JSON Schema dialect a schema declares.
 * @param {{ $schema?: string }} schema
 * @param {{ strict?: boolean }} [options] strict rejects unknown keywords, so a misspelled one fails; `required` inside `oneOf` stays allowed
 */
export const validator = (schema, { strict = false } = {}) => addFormats(new (String(schema.$schema).includes("2020-12") ? Ajv2020 : Ajv)({ allErrors: true, strict, ...(strict && { strictRequired: false }) }));

/**
 * A compiled validator for a shipped schema.
 * @param {string} name file name without `.schema.json`
 */
export const compileSchema = (name) => {
	const schema = readSchema(name);
	return validator(schema).compile(schema);
};
