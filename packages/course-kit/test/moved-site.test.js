/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { expect, test } from "vitest";

import courseKit from "../index.js";

test("a config from before 1.0.0 is told where the site went", () => {
	expect(() => courseKit({}, {})).toThrow(/@allons-y\/course-kit-website/);
});
