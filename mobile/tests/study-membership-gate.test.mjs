import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const ts = createRequire(import.meta.url)("typescript");
const source = readFileSync(new URL("../src/components/VerseStudy.tsx", import.meta.url), "utf8");
const parsed = ts.createSourceFile("VerseStudy.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const page = parsed.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "StudyPage");
// Exercise the screen's real initial state and access effect without mounting
// Bible data, maps or native modals. The remaining component is presentation.
const end = page.body.statements.findIndex((node) => ts.isVariableStatement(node) && node.declarationList.declarations.some((item) => item.name.getText(parsed) === "closePanel"));
assert.ok(end > 0);
const body = ts.factory.updateBlock(page.body, [
  ...page.body.statements.slice(0, end),
  ts.factory.createReturnStatement(ts.factory.createIdentifier("layer")),
]);
const screen = ts.factory.updateFunctionDeclaration(page, page.modifiers, page.asteriskToken, page.name, page.typeParameters, page.parameters, page.type, body);
const code = ts.transpileModule(ts.createPrinter().printNode(ts.EmitHint.Unspecified, screen, parsed), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function mount(panel, decision) {
  const module = { exports: {} }, effects = [], updates = [];
  let checks = 0, denied = 0;
  runInNewContext(code, {
    module, exports: module.exports,
    useInterfaceCopy: () => (text) => text,
    useReadingSize: () => 1,
    useApp: () => ({ profile: { language: "en" } }),
    useState: (initial) => [typeof initial === "function" ? initial() : initial, (value) => updates.push(value)],
    useEffect: (effect) => effects.push(effect),
    requireProAction: async (action) => {
      checks++;
      const allowed = await decision;
      if (allowed) action();
      return allowed;
    },
  });
  const initial = module.exports.StudyPage({ id: "web:JHN.1.1", panel, onPanelClose: () => denied++ });
  const cleanups = effects.map((effect) => effect());
  return { initial, updates, checks: () => checks, denied: () => denied, unmount: () => cleanups.forEach((fn) => fn?.()) };
}
const settled = () => new Promise(setImmediate);

test("an old Theology link never reveals the panel before membership is verified", async () => {
  let resolve;
  const pending = new Promise((done) => { resolve = done; });
  const screen = mount("theology", pending);
  assert.equal(screen.initial, null);
  assert.deepEqual(screen.updates, []);
  assert.equal(screen.checks(), 1);
  resolve(true);
  await settled();
  assert.deepEqual(screen.updates, ["theology"]);
  assert.equal(screen.denied(), 0);
});

test("a denied Theology link stays closed and returns to free study", async () => {
  const screen = mount("theology", false);
  await settled();
  assert.equal(screen.initial, null);
  assert.deepEqual(screen.updates, []);
  assert.equal(screen.denied(), 1);
});

test("leaving during verification cannot open a stale Theology panel", async () => {
  let resolve;
  const screen = mount("theology", new Promise((done) => { resolve = done; }));
  screen.unmount();
  resolve(true);
  await settled();
  assert.deepEqual(screen.updates, []);
  assert.equal(screen.denied(), 0);
});

test("free study links do not require a subscription check", async () => {
  for (const panel of [undefined, "simple", "deeper", "sources"]) {
    const screen = mount(panel, false);
    await settled();
    assert.equal(screen.initial, ["deeper", "sources"].includes(panel) ? panel : null);
    assert.equal(screen.checks(), 0);
  }
});
