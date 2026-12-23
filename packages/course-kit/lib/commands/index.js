/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Workspace commands: set up a workspace, add a course, give a course its own repo and fetch
 * every course. The `course-kit` command line and the Instructor Dashboard both call these.
 * @module
 */

export { addCourse } from "./add.js";
export { fetchCourses } from "./fetch.js";
export { hasGit } from "./git.js";
export { initWorkspace, WORKSPACE_SCRIPTS } from "./init.js";
export { findCourse, giveRepo, suggestedRepoName, UnverifiedRemoteError } from "./repo.js";
export { checkPrivacy, findPrivateFiles, parseRemote, privateName, syncService } from "./safety.js";
export { findWorkspace, readConfig } from "./workspace.js";
