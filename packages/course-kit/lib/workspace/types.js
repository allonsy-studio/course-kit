/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

/**
 * Types for the workspace files. Each mirrors its schema in `schemas/workspace/`.
 * @module
 */

/** @typedef {"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun"} Weekday */
/** @typedef {Record<string, unknown>} SettingValues */

/**
 * @typedef {object} WorkspaceConfig course-kit.json
 * @property {string} [$schema]
 * @property {1} schemaVersion
 * @property {string} id
 * @property {string} [name]
 * @property {{ id: string, path: string, remote?: string, archived?: boolean }[]} courses
 * @property {string[]} [plugins] npm names of the plugins that are on
 * @property {{ id: string, source: string, version: string }[]} [packs]
 */

/**
 * @typedef {object} Lms
 * @property {string} id
 * @property {string} name
 * @property {string} [platform] LMS product, such as "canvas"; matches an LMS plugin's `platform`
 * @property {boolean} [isDefault]
 * @property {string} [apiUrl]
 * @property {string} [docsUrl]
 * @property {boolean} [deprecated]
 * @property {string} [deprecationDate]
 * @property {string} [firstTermId]
 * @property {string} [lastTermId]
 */

/**
 * @typedef {object} TermDate
 * @property {string} date
 * @property {string} [endDate]
 * @property {"holiday" | "break" | "deadline" | "exams" | "other"} kind
 * @property {string} label
 */

/**
 * @typedef {object} Term
 * @property {string} id
 * @property {string} name
 * @property {string} startDate
 * @property {string} endDate
 * @property {TermDate[]} [dates]
 */

/** @typedef {{ id: string, title: string, textPath: string }} Policy */
/** @typedef {{ id: string, name: string, percent: number }} GradeCategory */

/**
 * @typedef {object} Institution an entry in institutions.json, in college pack format
 * @property {string} id
 * @property {string} name
 * @property {string} timezone
 * @property {{ id: string, version: string, publisher?: string, updated?: string }} [pack]
 * @property {Lms[]} [lms]
 * @property {Term[]} [terms]
 * @property {Policy[]} [policies]
 * @property {SettingValues} [settings]
 * @property {string[]} [lockedSettings]
 * @property {SettingValues} [localSettings]
 * @property {{ logo?: string, colors?: Record<string, string> }} [branding]
 */

/**
 * @typedef {object} Course course.json
 * @property {string} [$schema]
 * @property {string} id
 * @property {string} title
 * @property {string} [code]
 * @property {string} [institutionId]
 * @property {GradeCategory[]} [gradeCategories]
 * @property {Policy[]} [policies]
 * @property {SettingValues} [settings]
 */

/**
 * @typedef {object} MeetingTime
 * @property {string} id
 * @property {string} label
 * @property {Weekday[]} days
 * @property {string} startTime
 * @property {string} endTime
 * @property {string} [building]
 * @property {string} [room]
 * @property {string} [meetingUrl]
 */

/**
 * @typedef {object} Meeting
 * @property {string} id
 * @property {string} meetingTimeId
 * @property {string} date
 * @property {string} [planPath]
 * @property {boolean} [cancelled]
 */

/** @typedef {"kit" | "institution" | "instructor" | "course"} SnapshotLevel */

/**
 * @typedef {object} InForce what applied when the offering was created or last refreshed
 * @property {string} takenOn
 * @property {Record<string, { value: unknown, from: SnapshotLevel, locked?: true }>} settings
 * @property {GradeCategory[]} [gradeCategories]
 * @property {(Policy & { from: "institution" | "course" })[]} [policies]
 * @property {{ name: string, startDate: string, endDate: string, dates?: TermDate[] }} [term]
 */

/**
 * @typedef {object} Offering a file in a course's offerings/ folder
 * @property {string} id
 * @property {string} courseId
 * @property {string} termId
 * @property {string} [lmsId]
 * @property {string} section
 * @property {string} [collegeCode]
 * @property {"planned" | "current" | "finished"} status
 * @property {MeetingTime[]} [meetingTimes]
 * @property {Meeting[]} [meetings]
 * @property {SettingValues} [settings]
 * @property {InForce} [inForce]
 */

/**
 * @typedef {object} LoadedCourse a course with where it was read from
 * @property {Course} data
 * @property {string} dir absolute course folder
 * @property {{ data: Offering, file: string }[]} offerings
 */

/**
 * @typedef {object} Issue a problem found while loading or checking
 * @property {"error" | "warning"} severity
 * @property {string} file path relative to the workspace root
 * @property {string} path JSON pointer inside the file
 * @property {string} message
 */

/**
 * @typedef {object} Workspace everything committed in one workspace, as loaded
 * @property {string} root absolute workspace folder
 * @property {WorkspaceConfig} config
 * @property {SettingValues} settings settings.json, the instructor's defaults
 * @property {SettingValues} machine settings.local.json, this computer only
 * @property {Institution[]} institutions
 * @property {LoadedCourse[]} courses
 * @property {Issue[]} issues problems found while loading
 */

export {};
