// Rollback-only fixture for an EMPTY disposable local PostgreSQL database.
import { readFileSync } from "node:fs";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
process.stdout.write(
  read("../tests/sql/study_marks_fixture.sql") +
    read("../../supabase/migrations/20261203103009_study_saved_passages.sql") +
    read("../tests/sql/study_marks.sql"),
);
