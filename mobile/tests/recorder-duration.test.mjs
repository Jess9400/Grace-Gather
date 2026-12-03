import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const ts = createRequire(import.meta.url)("typescript");
const source = readFileSync(new URL("../src/components/Recorder.native.tsx", import.meta.url), "utf8");
const time = ms => `${Math.floor(ms / 60000)}`.padStart(2, "0") + ":" + `${Math.floor(ms / 1000) % 60}`.padStart(2, "0");
const settled = () => new Promise(setImmediate);
function recorderMount({ storage = new Map(), initialValue } = {}) {
  let cursor = 0, queued = [], tree;
  const slots = [], record = { isRecording: false, durationMillis: 0 }, recorder = { uri: null };
  const props = { language: "en", value: initialValue, onBusyChange() {}, onChange(id) { props.value = id; } };
  const react = {
    useState(initial) { const id = cursor++; if (!(id in slots)) slots[id] = initial; return [slots[id], value => { slots[id] = value; }]; },
    useRef(current) { const id = cursor++; return slots[id] ??= { current }; },
    useEffect(fn, deps) {
      const id = cursor++, previous = slots[id];
      if (!previous || deps.some((dep, index) => dep !== previous.deps[index])) {
        queued.push(() => { previous?.cleanup?.(); slots[id] = { deps, cleanup: fn() }; });
      }
    },
  };
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    react,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "expo-audio": { RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => recorder, useAudioRecorderState: () => record },
    "expo-crypto": { randomUUID: () => "sample" },
    "./ui": { Notice: "Notice", colors: {} },
    "react-native": { View: "View", Text: "Text", Pressable: "Pressable", ActivityIndicator: "ActivityIndicator", StyleSheet: { create: value => value } },
    "@expo/vector-icons": { Ionicons: "Icon" },
    "../lib/content": { copy: (_, key) => key },
    "../lib/recording-copy": { recordingCopy: () => ({ saved: "Recording ready" }), recordingTime: time },
    "../lib/storage": {
      protectAudio: async () => "protected-recording",
      getItem: async id => storage.get(id) ?? null,
      setItem: async (id, value) => storage.set(id, value),
    },
  };
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { module, exports: module.exports, require: name => mocks[name] });
  function render() {
    cursor = 0;
    tree = module.exports.default(props);
    const effects = queued; queued = []; effects.forEach(fn => fn());
    return tree;
  }
  function collectTimers(node) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(collectTimers);
    return [...(node.type === "Text" && /^\d{2}:\d{2}$/.test(node.props.children) ? [node.props.children] : []), ...collectTimers(node.props?.children)];
  }
  return { record, recorder, props, storage, render, timers: () => collectTimers(tree) };
}
test("stopping iPhone audio cannot reset the saved duration to 00:00; reopening restores it", async () => {
  const screen = recorderMount();
  screen.render();
  Object.assign(screen.record, { isRecording: true, durationMillis: 12500 });
  screen.render();
  assert.deepEqual(screen.timers(), ["00:12"]);
  // Expo resets the recorder state immediately after stop.
  Object.assign(screen.record, { isRecording: false, durationMillis: 0 });
  screen.recorder.uri = "file:///recording.m4a";
  screen.render();
  await settled();
  screen.render();
  await settled();
  screen.render();
  assert.equal(screen.props.value, "protected-recording");
  assert.deepEqual(screen.timers(), ["00:12"]);
  const reopened = recorderMount({ storage: screen.storage, initialValue: screen.props.value });
  reopened.render(); await settled(); reopened.render();
  assert.deepEqual(reopened.timers(), ["00:12"]);
});
test("an older recording without duration metadata never claims to be a zero-second file", async () => {
  const screen = recorderMount({ initialValue: "older-audio" });
  screen.render(); await settled(); screen.render();
  assert.deepEqual(screen.timers(), []);
});
