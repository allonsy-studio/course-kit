/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Types for the plugin API. A plugin is an npm package with a `courseKit` field in its
 * package.json (read without running any code) and a module whose default export is a
 * `definePlugin` definition (run only once the plugin is enabled).
 * @module
 */

/** @typedef {import("../workspace/types.js").Course} Course */
/** @typedef {import("../workspace/types.js").Institution} Institution */
/** @typedef {import("../workspace/types.js").Lms} Lms */
/** @typedef {import("../workspace/types.js").Offering} Offering */
/** @typedef {import("../workspace/types.js").Term} Term */
/** @typedef {import("../workspace/model.js").Scope} Scope */
/** @typedef {import("../private/store.js").CommittedTable} CommittedTable */
/** @typedef {import("../private/store.js").CrossCheck} CrossCheck */

/**
 * @typedef {object} PluginManifest the `courseKit` field of a plugin's package.json
 * @property {string} id short, permanent name: setting keys, page routes, commands and tables start with it
 * @property {number} apiVersion plugin API version it was written for; must equal `PLUGIN_API_VERSION`
 * @property {string} title shown in Settings, such as "Grading"
 * @property {string} entry module to import, relative to the package folder
 */

/**
 * @typedef {object} Command something the instructor runs, from the dashboard or `course-kit <id>:<name>`
 * @property {string} name lowercase words joined by hyphens
 * @property {string} title
 * @property {string} [description]
 * @property {(context: PluginContext, args: Record<string, unknown>) => CommandResult | void | Promise<CommandResult | void>} run
 */

/**
 * @typedef {object} CommandResult what a command hands back; the kit checks it and drops anything else
 * @property {string} [message] one sentence for the instructor, such as "Made grades.csv for CS 210."
 * @property {OutputFile[]} [files] files for the instructor to save or upload
 */

/**
 * @typedef {object} Page a localhost page, served at `/plugins/<id>/<path>` and never published
 * @property {string} path lowercase words joined by hyphens or slashes, such as "queue"
 * @property {string} title
 * @property {string} entry browser module, relative to the package folder
 * @property {string} [nav] side-menu group to list it under; leave out to reach it by link only
 */

/**
 * @typedef {object} FileGuide where the instructor finds a file in the LMS
 * @property {string} label such as "Gradebook CSV"
 * @property {string[]} steps one instruction per step, in order
 * @property {string[]} [accept] file extensions, such as ".csv"
 * @property {string} [docsUrl] the LMS's own help page
 */

/**
 * @typedef {object} LmsFile a file the instructor gave the plugin
 * @property {string} name file name as downloaded
 * @property {Uint8Array} data
 */

/**
 * @typedef {object} OutputFile a file the plugin made, for the instructor to upload to the LMS
 * @property {string} name
 * @property {Uint8Array | string} data
 * @property {string} mediaType such as "text/csv"
 * @property {string[]} instructions where and how to upload it, one step each
 */

/**
 * @typedef {object} RosterEntry one student as the LMS lists them
 * @property {string} lmsUserId the LMS's own ID for the student; matches grades back
 * @property {string} name
 * @property {string} [sortableName]
 * @property {string} [email]
 * @property {string} [sisId] the college's student ID, when the LMS shows it
 * @property {string} [section]
 */

/**
 * @typedef {object} LmsAssignment
 * @property {string} id permanent assignment ID
 * @property {string} title
 * @property {number} pointsPossible
 * @property {string} [lmsAssignmentId] the LMS's ID or column name, when known
 */

/**
 * @typedef {object} GradeRow
 * @property {string} lmsUserId
 * @property {string} assignmentId
 * @property {number | null} score null leaves the LMS value as it is
 * @property {boolean} [excused]
 */

/**
 * @typedef {object} FeedbackRow
 * @property {string} lmsUserId
 * @property {string} assignmentId
 * @property {string} text
 */

/**
 * @typedef {object} ExportTarget the offering and LMS an export is for; no names or file paths
 * @property {{ id: string, section: string }} offering
 * @property {{ id: string, name: string }} lms
 * @property {LmsFile} [template] the file downloaded from the LMS, when its format needs one
 */

/** @typedef {ExportTarget & { assignments: LmsAssignment[], grades: GradeRow[] }} GradeExport */
/** @typedef {ExportTarget & { assignments: LmsAssignment[], feedback: FeedbackRow[] }} FeedbackExport */

/**
 * @typedef {object} LmsAdapter what an LMS plugin adds: reads the roster from its LMS's files
 * and writes grades and feedback back to them. Grading itself is the same for every LMS.
 * @property {string} platform matches `platform` on an institution's LMS record, such as "canvas"
 * @property {string} name such as "Canvas"
 * @property {Partial<Record<"roster" | "grades" | "submissions" | "rubric", FileGuide>>} [files] what to download, and where
 * @property {(file: LmsFile) => RosterEntry[] | Promise<RosterEntry[]>} [readRoster]
 * @property {(request: GradeExport) => OutputFile | Promise<OutputFile>} [writeGrades]
 * @property {(request: FeedbackExport) => OutputFile[] | Promise<OutputFile[]>} [writeFeedback]
 */

/**
 * @typedef {object} PluginDefinition the default export of a plugin's entry module. Every part is optional.
 * @property {Record<string, Record<string, unknown>>} [settings] JSON Schema properties by key, each with `default`, `title` and `description`; stored as `<id>.<key>` in the cascade
 * @property {Record<string, Record<string, unknown>>} [schemas] JSON Schemas for the plugin's own data files, by name
 * @property {string} [migrations] folder of numbered SQL migrations for the plugin's tables in the private store, relative to the package
 * @property {Record<string, CommittedTable>} [committed] tables for the course records its private tables link to, by name; each name starts with the plugin ID, such as "grading_criterion"
 * @property {CrossCheck[]} [checks] links and files its private tables must keep, run with the kit's own checks
 * @property {Command[]} [commands]
 * @property {Page[]} [pages]
 * @property {string[]} [components] WebC component globs, relative to the package
 * @property {string} [skills] folder of skills, relative to the package
 * @property {LmsAdapter} [lms]
 */

/**
 * @typedef {"on" | "off" | "missing" | "incompatible" | "broken"} PluginState
 * - on: listed in course-kit.json and loaded
 * - off: installed but not listed; its code was not run
 * - missing: listed but not installed
 * - incompatible: written for another plugin API version
 * - broken: enabled, but its manifest or module has problems
 */

/**
 * @typedef {object} PluginStatus one plugin, as the Settings page lists it
 * @property {string} name npm package name
 * @property {boolean} enabled listed in course-kit.json
 * @property {PluginState} state
 * @property {string} [id]
 * @property {string} [title]
 * @property {string} [version]
 * @property {string} [description]
 * @property {string} [publisher] who made it, from its package.json author
 * @property {PluginSource} [source] where the workspace gets it from
 * @property {string} message one plain sentence about its state, for instructors
 * @property {string} [details] the technical reason, for whoever fixes it
 */

/**
 * @typedef {"npm" | "git" | "local" | "unknown"} PluginSource where a plugin comes from: the npm
 * registry, a git repository, a folder on this computer, or not in the workspace package.json
 */

/**
 * @typedef {object} LoadedPlugin an enabled plugin, ready to use
 * @property {string} name
 * @property {string} version
 * @property {PluginManifest} manifest
 * @property {PluginDefinition} definition
 * @property {string} dir absolute package folder, for the host only; never given to other plugins
 */

/**
 * @typedef {object} DataApi read-only course and college data. Every record is a frozen copy,
 * so a plugin cannot change the workspace by accident, and no file path is exposed.
 * @property {() => Readonly<{ id: string, name?: string }>} workspace
 * @property {() => readonly Readonly<Institution>[]} institutions
 * @property {(id: string) => Readonly<Institution> | undefined} institution
 * @property {(id: string) => Readonly<Term> | undefined} term
 * @property {() => readonly Readonly<Course>[]} courses
 * @property {(id: string) => Readonly<Course> | undefined} course
 * @property {(filter?: { courseId?: string, status?: Offering["status"] }) => readonly Readonly<Offering>[]} offerings
 * @property {(id: string) => Readonly<Offering> | undefined} offering
 * @property {(offeringId: string) => Readonly<Lms> | undefined} lms the LMS an offering uses
 * @property {(scope?: Scope) => Readonly<Record<string, unknown>>} settings core setting values in force
 */

/**
 * @typedef {object} PluginContext what a command receives
 * @property {Readonly<{ id: string, name: string, title: string, version: string }>} plugin
 * @property {DataApi} data
 * @property {(scope?: Scope) => Readonly<Record<string, unknown>>} settings this plugin's own setting values, by key without the `<id>.` prefix
 * @property {(name: string, data: unknown) => import("../workspace/schemas.js").SchemaError[]} validate checks data against one of this plugin's schemas
 */

export {};
