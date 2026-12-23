#!/usr/bin/env node
/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */
import { main } from "../lib/cli/index.js";

process.exitCode = await main(process.argv.slice(2));
