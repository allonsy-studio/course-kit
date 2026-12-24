CREATE TABLE grading_submission (
	id TEXT PRIMARY KEY,
	enrollment_id TEXT NOT NULL REFERENCES enrollment ON DELETE CASCADE,
	assignment_id TEXT NOT NULL
) STRICT;

-- path is relative to the private data folder.
CREATE TABLE grading_submission_file (
	submission_id TEXT NOT NULL REFERENCES grading_submission ON DELETE CASCADE,
	path TEXT NOT NULL,
	PRIMARY KEY (submission_id, path)
) STRICT;
