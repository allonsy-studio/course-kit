/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/** A request that can't be done, with a message written for the instructor. */
export class Problem extends Error {
	/**
	 * @param {number} status HTTP status
	 * @param {string} message
	 * @param {Record<string, string>} [fields] what is wrong with each submitted value
	 */
	constructor(status, message, fields) {
		super(message);
		this.name = "Problem";
		this.status = status;
		this.fields = fields;
	}
}

/**
 * A 422 answer: values the instructor can fix.
 * @param {Record<string, string>} fields message by field
 */
export const invalid = (fields) => new Problem(422, "Some values were not saved.", fields);
