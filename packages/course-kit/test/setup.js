/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import path from "node:path";

// Tests resolve paths such as `test/fixtures` from the package root, as `node --test` did.
process.chdir(path.resolve(import.meta.dirname, ".."));
