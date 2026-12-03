import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const source = readFileSync(
  new URL("../src/lib/study-marks.ts", import.meta.url),
  "utf8",
);
function library(requireUser) {
  const module = { exports: {} };
  runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      module,
      exports: module.exports,
      require: (name) => {
        assert.equal(name, "./backend");
        return { requireUser };
      },
    },
  );
  return module.exports;
}
test("Scripture marks preserve exact edition, text and verse identity without client ownership claims", async () => {
  const calls = [];
  const lib = library(async () => ({
    client: {
      rpc: async (...args) => {
        calls.push(args);
        return { data: { id: "saved" } };
      },
    },
  }));
  const verse = {
    id: "dra:ROM.12.15",
    reference: "Romans 12:15",
    text: "Rejoice with them that rejoice; weep with them that weep.",
    editionName: "Douay-Rheims 1899",
  };
  assert.equal((await lib.saveStudyMark(verse, "highlight")).id, "saved");
  const [rpc, args] = calls[0];
  assert.equal(rpc, "study_passage_marks");
  assert.equal(args.p_action, "save");
  assert.deepEqual(JSON.parse(JSON.stringify(args.p_data)), {
    kind: "highlight",
    verse: verse.id,
    reference: verse.reference,
    body: verse.text,
    edition: verse.editionName,
  });
  assert.equal("user_id" in args.p_data, false);
});
test("mark storage does not report a successful save when sign-in or server authorization fails", async () => {
  const denied = new Error("pro_required");
  const lib = library(async () => ({
    client: { rpc: async () => ({ error: denied }) },
  }));
  await assert.rejects(lib.studyMarks("save", {}), (error) => error === denied);
  const signedOut = library(async () => {
    throw Error("sign_in_required");
  });
  await assert.rejects(
    signedOut.studyMarks("list", { kind: "saved" }),
    /sign_in_required/,
  );
});
