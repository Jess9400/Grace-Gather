import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// On iPhone, text placed directly inside a View (even a single space such as
// {" "}) stops the screen with "Text strings must be rendered within a <Text>
// component". The web preview only logs a warning, so it is easy to miss.
const root = fileURLToPath(new URL("../", import.meta.url));
const ts = createRequire(import.meta.url)("typescript");
const containers = new Set([
  "View",
  "ScrollView",
  "Pressable",
  "SafeAreaView",
  "KeyboardAvoidingView",
  "Animated.View",
]);
const walk = (dir) =>
  readdirSync(root + dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(root + path).isDirectory()) return walk(path);
    return name.endsWith(".tsx") ? [path] : [];
  });

test("no bare text directly inside layout containers", () => {
  const found = [];
  for (const file of [...walk("src/app"), ...walk("src/components")]) {
    const source = ts.createSourceFile(
      file,
      readFileSync(root + file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const visit = (node) => {
      if (
        ts.isJsxElement(node) &&
        containers.has(node.openingElement.tagName.getText())
      ) {
        for (const child of node.children) {
          const bare =
            (ts.isJsxText(child) && child.text.trim()) ||
            (ts.isJsxExpression(child) &&
              child.expression &&
              (ts.isStringLiteral(child.expression) ||
                ts.isNoSubstitutionTemplateLiteral(child.expression)));
          if (bare) {
            const line =
              source.getLineAndCharacterOfPosition(child.getStart()).line + 1;
            found.push(`${file}:${line}`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(found, []);
});
