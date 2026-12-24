/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Schema checks for the workspace files, also exported as `@allons-y/course-kit/validate`. Runs in
 * Node and the browser, so nothing here may import a Node built-in.
 * @module
 */

import { Ajv2020 } from "ajv/dist/2020.js";
import common from "../../schemas/workspace/common.schema.json" with { type: "json" };
import settings from "../../schemas/workspace/settings.schema.json" with { type: "json" };
import courseKit from "../../schemas/workspace/course-kit.schema.json" with { type: "json" };
import institution from "../../schemas/workspace/institution.schema.json" with { type: "json" };
import institutions from "../../schemas/workspace/institutions.schema.json" with { type: "json" };
import course from "../../schemas/workspace/course.schema.json" with { type: "json" };
import offering from "../../schemas/workspace/offering.schema.json" with { type: "json" };

/** @typedef {import("./settings.js").SettingSchema} SettingSchema */
/** @typedef {"course-kit" | "settings" | "institution" | "institutions" | "course" | "offering"} FileKind */

/**
 * @typedef {object} SchemaError
 * @property {string} path JSON pointer to the value, `""` for the whole file
 * @property {string} message
 */

/** @type {Record<FileKind | "common", any>} */
const SCHEMAS = { common, settings, "course-kit": courseKit, institution, institutions, course, offering };

/** Annotations the Settings page and `describe` read; registered so strict mode accepts them. */
const VOCABULARY = ["x-ai", "x-control", "x-dependsOn", "x-field", "x-machineLocal", "x-patternMessage", "x-plugin", "x-unit"];

/**
 * A workspace schema as parsed JSON.
 * @param {FileKind | "common"} name
 * @returns {any}
 */
export const readSchema = (name) => SCHEMAS[name];

/** @type {Ajv2020 | undefined} */
let ajv;

/** Compiles on first use only, so commands that never validate pay nothing. */
function validator() {
	if (!ajv) {
		const instance = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, verbose: true });
		instance.addVocabulary(VOCABULARY);
		for (const schema of Object.values(SCHEMAS)) instance.addSchema(schema);
		ajv = instance;
	}
	return ajv;
}

/** Plain names for JSON Schema types. */
const TYPES = /** @type {Record<string, string>} */ ({
	boolean: "on or off (true or false)",
	integer: "a whole number",
	number: "a number",
	string: "text",
	array: "a list",
	object: "a group of fields",
	null: "empty",
});

/**
 * Plain-language message for one Ajv error.
 * @param {import("ajv").ErrorObject} error
 */
function describe(error) {
	const p = /** @type {Record<string, any>} */ (error.params);
	switch (error.keyword) {
		case "required":
			return `is missing "${p.missingProperty}"`;
		case "additionalProperties":
			return `has "${p.additionalProperty}", which is not a known field`;
		case "enum":
			return `must be one of ${p.allowedValues.map((/** @type {unknown} */ v) => JSON.stringify(v)).join(", ")}`;
		case "dependentRequired":
			return `has "${p.property}" without "${p.missingProperty}"`;
		case "not":
			return "cannot have both a meeting link and a building or room";
		case "minimum":
			return `must be ${p.limit} or more`;
		case "maximum":
			return `must be ${p.limit} or less`;
		case "exclusiveMinimum":
			return `must be more than ${p.limit}`;
		case "exclusiveMaximum":
			return `must be less than ${p.limit}`;
		case "minLength":
			return p.limit === 1 ? "cannot be empty" : `must be at least ${p.limit} characters`;
		case "maxLength":
			return `must be ${p.limit} characters or fewer`;
		case "minItems":
			return `must list at least ${p.limit}`;
		case "uniqueItems":
			return "lists the same value twice";
		case "const":
			return `must be ${JSON.stringify(p.allowedValue)}`;
		case "type":
			return `must be ${TYPES[String(p.type)] ?? p.type}`;
		case "pattern":
			return error.parentSchema?.["x-patternMessage"] ?? "is not in the expected form";
		case "format":
			return "is not in the expected form";
		default:
			return error.message ?? "is not valid";
	}
}

/**
 * Turns Ajv errors into plain-language messages, one per value and problem.
 * @param {import("ajv").ErrorObject[] | null | undefined} errors
 * @returns {SchemaError[]}
 */
function toErrors(errors) {
	/** @type {SchemaError[]} */
	const out = [];
	const seen = new Set();
	for (const error of errors ?? []) {
		// `anyOf` and `if` repeat the failures of their branches.
		if (error.keyword === "anyOf" || error.keyword === "if") continue;
		const message = describe(error);
		const key = `${error.instancePath} ${message}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({ path: error.instancePath, message });
	}
	return out;
}

/**
 * Checks data against a workspace file schema.
 * @param {FileKind} kind
 * @param {unknown} data
 * @returns {SchemaError[]} empty when valid
 */
export function validate(kind, data) {
	const check = validator().getSchema(`/schemas/workspace/${kind}.schema.json`);
	if (!check) throw new Error(`No workspace schema "${kind}".`);
	return check(data) ? [] : toErrors(check.errors);
}

/**
 * Checks data against a schema from outside the kit, such as a plugin's. The schema is compiled
 * once per `$id` beside the workspace schemas, so it can `$ref` `/schemas/workspace/common.schema.json`.
 * @param {{ $id: string } & Record<string, unknown>} schema
 * @param {unknown} data
 * @returns {SchemaError[]} empty when valid
 * @throws {Error} when the schema itself is invalid
 */
export function validateAgainst(schema, data) {
	const ajv = validator();
	const check = ajv.getSchema(schema.$id) ?? ajv.compile(schema);
	return check(data) ? [] : toErrors(check.errors);
}

/**
 * Checks new setting values, core or plugin, before they are saved.
 * @param {readonly SettingSchema[]} schemas settings that can be saved, such as `settingSchemas()`
 * @param {Record<string, unknown>} values by stored key
 * @returns {Record<string, string>} what is wrong by key, reading on from the setting's title; empty when valid
 */
export function validateSettings(schemas, values) {
	/** @type {Record<string, string>} */
	const errors = {};
	for (const [key, value] of Object.entries(values)) {
		const setting = schemas.find((s) => s.key === key);
		if (!setting) {
			errors[key] = "is not a known setting";
			continue;
		}
		const found = Object.hasOwn(settings.properties, key) ? validate("settings", { [key]: value }) : checkPluginValue(setting, value);
		if (found[0]) errors[key] = found[0].message;
	}
	return errors;
}

/**
 * Ajv keeps each compiled schema by object, so a plugin's is compiled once.
 * @param {SettingSchema} setting
 * @param {unknown} value
 */
function checkPluginValue({ schema }, value) {
	const check = validator().compile(schema);
	return check(value) ? [] : toErrors(check.errors);
}
