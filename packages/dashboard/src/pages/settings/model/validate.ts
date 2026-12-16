/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import type { SettingDefinition, SettingValue } from "./types.js";

/**
 * Checks a value against its definition.
 * @returns A message to show beside the field, or null when the value is valid.
 */
export function validateSetting(definition: SettingDefinition, value: SettingValue): string | null {
	switch (definition.type) {
		case "boolean":
			return typeof value === "boolean" ? null : "Choose on or off.";
		case "number": {
			if (typeof value !== "number" || Number.isNaN(value)) return `Enter a whole number from ${definition.min} to ${definition.max}.`;
			if (!Number.isInteger(value)) return `Enter a whole number from ${definition.min} to ${definition.max}.`;
			if (value < definition.min || value > definition.max) return `${value} is out of range. Enter a whole number from ${definition.min} to ${definition.max}.`;
			return null;
		}
		case "text": {
			if (typeof value !== "string") return "Enter text.";
			if (!definition.allowEmpty && value.trim() === "") return `Enter a ${definition.field.toLowerCase()}.`;
			if (definition.maxLength && value.length > definition.maxLength) return `Use ${definition.maxLength} characters or fewer.`;
			if (/[\\/:*?"<>|]/.test(value)) return 'Leave out \\ / : * ? " < > and |, which file names cannot use.';
			return null;
		}
		case "path":
			return typeof value === "string" && value.trim() !== "" ? null : "Enter a folder path.";
		case "secret":
			return typeof value === "string" ? null : "Paste the key as text.";
		case "summary":
			return null;
	}
}

/**
 * Validates a set of changes.
 * @returns Messages by setting key; empty when every value is valid.
 */
export function validateChanges(definitions: SettingDefinition[], changes: Record<string, SettingValue>): Record<string, string> {
	const errors: Record<string, string> = {};
	for (const [key, value] of Object.entries(changes)) {
		const definition = definitions.find((d) => d.key === key);
		const message = definition ? validateSetting(definition, value) : "Unknown setting.";
		if (message) errors[key] = message;
	}
	return errors;
}
