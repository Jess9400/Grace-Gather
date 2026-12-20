import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const profiles = require("../eas.json").build;
const app = require("../app.json").expo;
const code = ts.transpileModule(readFileSync(new URL("../app.config.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function resolve(env) {
  const exports = {};
  runInNewContext(code, { exports, process: { env }, require: () => ({
    withInfoPlist: config => config, withPodfile: config => config,
  }) });
  return exports.default({ config: app });
}

test("future iOS profiles use fingerprinted updates on separate channels", () => {
  assert.equal(profiles["testflight-payments"].extends, "testflight");
  assert.equal(profiles["ios-release-candidate"].extends, "testflight-payments");
  assert.equal(profiles["ios-release-candidate"].channel, profiles.production.channel);
  for (const name of ["testflight", "production"]) {
    const config = resolve(profiles[name].env);
    assert.equal(config.runtimeVersion.policy, "fingerprint");
    assert.equal(config.updates.url, "https://u.expo.dev/" + config.extra.eas.projectId);
    assert.equal(profiles[name].channel, "ios-" + name);
  }
  assert.equal(resolve({}).updates.enabled, false);
  assert.equal(resolve(profiles["android-preview"].env).updates.enabled, false);
});
