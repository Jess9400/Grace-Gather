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
  ...page.body.statements.slice(0, end + 1),
  ts.factory.createReturnStatement(ts.factory.createObjectLiteralExpression([
    ts.factory.createShorthandPropertyAssignment("layer"),
    ts.factory.createShorthandPropertyAssignment("closePanel"),
  ])),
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
    useRef: (current) => ({ current }),
    useEffect: (effect) => effects.push(effect),
    requireProAction: async (action, isActive) => {
      checks++;
      const allowed = await decision;
      if (allowed && isActive()) action();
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
  assert.equal(screen.initial.layer, "checking");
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
  assert.equal(screen.initial.layer, "checking");
  assert.deepEqual(screen.updates, [null]);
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
    assert.equal(screen.initial.layer, ["deeper", "sources"].includes(panel) ? panel : null);
    assert.equal(screen.checks(), 0);
  }
});

test("closing the loading sheet prevents a late access check from reopening it", async () => {
  let resolve;
  const screen = mount("theology", new Promise((done) => { resolve = done; }));
  screen.initial.closePanel();
  assert.deepEqual(screen.updates, [null]);
  assert.equal(screen.denied(), 1);
  resolve(true);
  await settled();
  assert.deepEqual(screen.updates, [null]);
});

test("Pro tool tiles verify before mounting a native tool modal, including Theology", async () => {
  const source = readFileSync(new URL("../src/app/pro.tsx", import.meta.url), "utf8");
  const parsed = ts.createSourceFile("pro.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let gate;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "openStudyTool") gate = node;
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  assert.ok(gate);
  assert.doesNotMatch(source, /accessInPanel/);
  assert.match(source, /openStudyTool\(item.title, item.onPress\)/);
  const gateCode = ts.transpileModule(gate.getText(parsed), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const allowed of [true, false]) {
    let resolve, opened = 0, checks = 0;
    const states = [], toolRequest = { current: 0 }, toolBusy = { current: false };
    const context = { toolRequest, toolBusy, setCheckingTool: value => states.push(value),
      requireProAction: async (action, active) => {
        checks++;
        await new Promise(done => { resolve = done; });
        if (allowed && active()) action();
      },
    };
    runInNewContext(gateCode + "globalThis.open = openStudyTool", context);
    const pending = context.open("Theology", () => opened++);
    await context.open("Words", () => opened++); // Ignore a second tap during verification.
    assert.equal(checks, 1);
    assert.equal(opened, 0, "no native tool sheet is mounted while access is unknown");
    assert.deepEqual(states, ["Theology"]);
    resolve();
    await pending;
    assert.equal(opened, Number(allowed));
    assert.equal(states.at(-1), null);
    assert.equal(toolBusy.current, false);
  }
  const chapter = readFileSync(new URL("../src/components/ChapterStudyPanel.tsx", import.meta.url), "utf8");
  assert.match(chapter, /<Modal\s+visible=\{allowed\}/);
  assert.match(source, /ActivityIndicator/);
});
