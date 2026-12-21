-- Copyright 2026 Allons-y Studio
-- SPDX-License-Identifier: MPL-2.0
--
-- The private store as approved in the data model (2026-12-16). Columns marked * hold the ID of a
-- record in the committed workspace files; SQLite cannot enforce those, so checkPrivateStore does.
-- Times are ISO 8601 in UTC; dates are YYYY-MM-DD.

CREATE TABLE student (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	email TEXT
) STRICT;

CREATE TABLE student_lms_id (
	student_id TEXT NOT NULL REFERENCES student ON DELETE CASCADE,
	lms_id TEXT NOT NULL, -- *
	external_id TEXT NOT NULL,
	PRIMARY KEY (student_id, lms_id),
	UNIQUE (lms_id, external_id)
) STRICT;

CREATE TABLE enrollment (
	id TEXT PRIMARY KEY,
	student_id TEXT NOT NULL REFERENCES student ON DELETE CASCADE,
	offering_id TEXT NOT NULL, -- *
	status TEXT NOT NULL CHECK (status IN ('enrolled', 'withdrawn')),
	UNIQUE (student_id, offering_id)
) STRICT;
CREATE INDEX enrollment_offering ON enrollment (offering_id);

-- What the instructor has to do, such as extra time. Never a diagnosis.
CREATE TABLE accommodation (
	id TEXT PRIMARY KEY,
	student_id TEXT NOT NULL REFERENCES student ON DELETE CASCADE,
	kind TEXT NOT NULL,
	extra_time_percent INTEGER CHECK (extra_time_percent >= 0),
	starts_on TEXT,
	ends_on TEXT,
	CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on)
) STRICT;
CREATE INDEX accommodation_student ON accommodation (student_id);

CREATE TABLE grader (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL
) STRICT;

CREATE TABLE submission (
	id TEXT PRIMARY KEY,
	enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE,
	assignment_id TEXT NOT NULL, -- *
	attempt_no INTEGER NOT NULL CHECK (attempt_no > 0),
	submitted_at TEXT,
	UNIQUE (enrollment_id, assignment_id, attempt_no)
) STRICT;

-- path is relative to the private data folder.
CREATE TABLE submission_file (
	submission_id TEXT NOT NULL REFERENCES submission ON DELETE CASCADE,
	path TEXT NOT NULL,
	PRIMARY KEY (submission_id, path)
) STRICT;

CREATE TABLE score (
	id TEXT PRIMARY KEY,
	submission_id TEXT NOT NULL REFERENCES submission ON DELETE CASCADE,
	rubric_id TEXT NOT NULL, -- *
	rubric_version INTEGER NOT NULL CHECK (rubric_version > 0),
	state TEXT NOT NULL CHECK (state IN ('draft', 'confirmed', 'withdrawn')),
	decided_at TEXT,
	decided_by TEXT REFERENCES grader,
	CHECK (state = 'draft' OR (decided_at IS NOT NULL AND decided_by IS NOT NULL))
) STRICT;
CREATE INDEX score_submission ON score (submission_id, state);
CREATE INDEX score_grader ON score (decided_by);

-- Feedback is written fresh for each student and criterion and kept as the student received it.
CREATE TABLE criterion_score (
	score_id TEXT NOT NULL REFERENCES score ON DELETE CASCADE,
	criterion_id TEXT NOT NULL, -- *
	level_id TEXT, -- *
	points INTEGER NOT NULL CHECK (points >= 0),
	feedback TEXT,
	PRIMARY KEY (score_id, criterion_id)
) STRICT;

-- One row per student and class meeting, so a lecture and a lab on the same day each count.
CREATE TABLE attendance (
	enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE,
	meeting_id TEXT NOT NULL, -- *
	status TEXT NOT NULL CHECK (status IN ('present', 'excused', 'absent')),
	PRIMARY KEY (enrollment_id, meeting_id)
) STRICT;

-- Only the uses. The limit is the extensionLimit setting; the new due time is derived.
CREATE TABLE extension (
	enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE,
	assignment_id TEXT NOT NULL, -- *
	hours INTEGER NOT NULL CHECK (hours > 0),
	granted_on TEXT NOT NULL,
	PRIMARY KEY (enrollment_id, assignment_id)
) STRICT;

-- Private per-student notes. A to-do is a note with todo = 1; done_at marks it finished.
CREATE TABLE note (
	id TEXT PRIMARY KEY,
	enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE,
	written_at TEXT NOT NULL,
	body TEXT NOT NULL,
	todo INTEGER NOT NULL DEFAULT 0 CHECK (todo IN (0, 1)),
	done_at TEXT,
	CHECK (done_at IS NULL OR todo = 1)
) STRICT;
CREATE INDEX note_enrollment ON note (enrollment_id, written_at);
CREATE INDEX note_open_todo ON note (enrollment_id) WHERE todo = 1 AND done_at IS NULL;

-- Teaching assistant drafts. Never a score: the instructor confirms every level.
CREATE TABLE suggestion (
	id TEXT PRIMARY KEY,
	submission_id TEXT NOT NULL REFERENCES submission ON DELETE CASCADE,
	criterion_id TEXT NOT NULL, -- *
	level_id TEXT, -- *
	feedback TEXT,
	model TEXT NOT NULL,
	created_at TEXT NOT NULL
) STRICT;
CREATE INDEX suggestion_submission ON suggestion (submission_id);

CREATE TABLE export (
	id TEXT PRIMARY KEY,
	created_at TEXT NOT NULL,
	recipient TEXT,
	real_data INTEGER NOT NULL CHECK (real_data IN (0, 1))
) STRICT;

CREATE TABLE export_alias (
	export_id TEXT NOT NULL REFERENCES export ON DELETE CASCADE,
	student_id TEXT NOT NULL REFERENCES student ON DELETE CASCADE,
	alias TEXT NOT NULL,
	PRIMARY KEY (export_id, student_id),
	UNIQUE (export_id, alias)
) STRICT;
CREATE INDEX export_alias_student ON export_alias (student_id);

-- Old values, so an edit can be undone.
CREATE TABLE change_log (
	id INTEGER PRIMARY KEY,
	table_name TEXT NOT NULL,
	row_key TEXT NOT NULL,
	old_value TEXT,
	changed_at TEXT NOT NULL
) STRICT;
