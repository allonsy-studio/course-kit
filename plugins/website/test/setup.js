/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { packageRoot } from "../lib/paths.js";

// Tests resolve paths such as `preview/content` from the package root, as `node --test` did.
process.chdir(packageRoot);
