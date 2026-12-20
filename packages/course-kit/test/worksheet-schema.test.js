/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

import { packageRoot } from "../lib/paths.js";

const schema = JSON.parse(fs.readFileSync(path.join(packageRoot, "schemas", "worksheet.schema.json"), "utf8"));
const validate = addFormats(new Ajv2020({ allErrors: true, strict: false })).compile(schema);

test("the worksheet schema has the `order` that <practice-index> sorts by", () => {
	expect(schema.properties.order.type).toBe("integer");
	const base = { title: "Practice 1", heading: "Practice 1", sections: [] };
	expect(validate({ ...base, order: 2 }), JSON.stringify(validate.errors)).toBeTruthy();
	expect(!validate({ ...base, order: "first" })).toBeTruthy();
	expect(!validate({ ...base, order: 1.5 })).toBeTruthy();
});

test("every worksheet field a component reads for the index is in the schema", () => {
	const source = fs.readFileSync(path.join(packageRoot, "components", "site", "practice-index.webc"), "utf8");
	for (const field of [...source.matchAll(/data\.worksheet\??\.(\w+)/g)].map((match) => match[1])) expect(field in schema.properties, `${field} is not in worksheet.schema.json`).toBeTruthy();
});
