/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

import { packageRoot } from "../lib/paths.js";
import { compileSchema, readSchema } from "./schema-validator.js";

const schema = readSchema("worksheet");
const validate = compileSchema("worksheet");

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
