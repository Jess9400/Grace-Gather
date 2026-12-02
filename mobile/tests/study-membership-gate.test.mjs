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

test("the Theology tile opens its checking sheet immediately instead of waiting behind another gate", () => {
  const workspaceSource = readFileSync(new URL("../src/app/pro.tsx", import.meta.url), "utf8");
  const workspace = ts.createSourceFile("pro.tsx", workspaceSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let tile, press;
  function visit(node) {
    if (ts.isObjectLiteralExpression(node) && node.properties.some(prop =>
      ts.isPropertyAssignment(prop) && prop.name.getText(workspace) === "onPress" &&
      prop.initializer.getText(workspace).includes('setTool("theology")'))) tile = node;
    if (ts.isJsxAttribute(node) && node.name.text === "onPress" &&
      node.initializer?.expression?.getText(workspace).includes("item.accessInPanel")) press = node.initializer.expression;
    ts.forEachChild(node, visit);
  }
  visit(workspace);
  assert.ok(tile && press);
  assert.ok(tile.properties.some(prop => ts.isPropertyAssignment(prop) &&
    prop.name.getText(workspace) === "accessInPanel" && prop.initializer.kind === ts.SyntaxKind.TrueKeyword));
  const pressCode = ts.transpileModule(`(${press.getText(workspace)})()`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const accessInPanel of [true, false]) {
    let opened = 0, checks = 0;
    runInNewContext(pressCode, {
      item: { accessInPanel, onPress: () => opened++ },
      requireProAction: action => { checks++; action(); },
    });
    assert.equal(opened, 1);
    assert.equal(checks, accessInPanel ? 0 : 1);
  }
});
