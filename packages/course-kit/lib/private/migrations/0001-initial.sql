-- Copyright 2026 Allons-y Studio
-- SPDX-License-Identifier: MPL-2.0
--
-- The core private store. Columns marked * hold the ID of a record in the committed workspace
-- files; SQLite cannot enforce those, so checkPrivateStore does. Plugins add their own tables,
-- such as submissions and scores, in their own migrations.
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

-- One row per student and class meeting, so a lecture and a lab on the same day each count.
CREATE TABLE attendance (
	enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE,
	meeting_id TEXT NOT NULL, -- *
	status TEXT NOT NULL CHECK (status IN ('present', 'excused', 'absent')),
	PRIMARY KEY (enrollment_id, meeting_id)
) STRICT;

-- Only the uses. The limit is the extensionLimit setting; the new due time is derived from the
-- assignment, which the grading plugin owns and checks.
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

-- Old values, so an edit can be undone. A row about a student names them in student_id, so
-- deleting the student deletes their old values too.
CREATE TABLE change_log (
	id INTEGER PRIMARY KEY,
	student_id TEXT REFERENCES student ON DELETE CASCADE,
	table_name TEXT NOT NULL,
	row_key TEXT NOT NULL,
	old_value TEXT,
	changed_at TEXT NOT NULL
) STRICT;
CREATE INDEX change_log_student ON change_log (student_id);
