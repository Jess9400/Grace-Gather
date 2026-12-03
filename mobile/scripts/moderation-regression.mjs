// Emit a rollback-only test script for an EMPTY disposable PostgreSQL database.
// node mobile/scripts/moderation-regression.mjs | psql <local test connection> -v ON_ERROR_STOP=1
import { readFileSync } from "node:fs";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
let sql = read("../tests/sql/moderation_human_fixture.sql");
for (const [file, name] of [
  ["20261115191219_moderation_safety_recheck.sql", "moderation_recheck_finish"],
  ["20261116190220_community_safety_priority.sql", "moderation_recheck_finish_priority"],
]) {
  const source = read("../../supabase/migrations/" + file);
  const start = source.indexOf("create function public." + name + "(");
  const end = /end;? \$\$;/.exec(source.slice(start));
  if (start < 0 || !end) throw Error("Missing recheck test function");
  sql += source.slice(start, start + end.index + end[0].length) + "\n";
}
sql += read("../../supabase/migrations/20261203093403_moderation_human_decision.sql");
sql += read("../tests/sql/moderation_human_decision.sql");
process.stdout.write(sql);
