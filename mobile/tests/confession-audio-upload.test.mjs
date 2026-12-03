import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { confessionAudioError, confessionAudioType, CONFESSION_AUDIO_MAX_BYTES } from "../../supabase/functions/_shared/confession-audio-upload.js";
const ts = createRequire(import.meta.url)("typescript");
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

function uploadFixture(size, resultError = null) {
  let requests = 0, cleared = 0, received;
  // Match Expo's native File. slice() constructs a Blob from typed arrays,
  // which React Native does not support (a browser File hid this failure).
  const file = {
    name: "recording.m4a", uri: "file:///private/recording.m4a", type: "audio/x-m4a", size,
    bytes: async () => new Uint8Array(size),
    slice() { throw Error("Creating blobs from ArrayBuffer and ArrayBufferView are not supported"); },
  };
  class NativeFormData { constructor() { this._parts = []; } }
  const transport = { exports: {} };
  runInNewContext(ts.transpileModule(read("../node_modules/expo/src/winter/FormData.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: transport, exports: transport.exports, Blob, Error });
  const PatchedFormData = transport.exports.installFormDataPatch(NativeFormData);
  const encoder = { exports: {} };
  runInNewContext(ts.transpileModule(read("../node_modules/expo/src/winter/fetch/convertFormData.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: encoder, exports: encoder.exports, Blob, Uint8Array, TextEncoder, Error, require: () => ({ blobToArrayBufferAsync: blob => blob.arrayBuffer() }) });
  const module = { exports: {} };
  const deps = {
    "expo-file-system": { File: class { constructor() { return file; } } },
    "./storage": { playableAudio: async () => "file:///private/recording.m4a", clearPlayback: () => cleared++ },
    "expo/fetch": { fetch: async (url, options) => {
      requests++;
      // Serialize the actual client FormData, then parse it as the server does.
      const encoded = await encoder.exports.convertFormDataAsync(options.body);
      const request = new Request(url, { ...options, body: encoded.body,
        headers: { ...options.headers, "Content-Type": `multipart/form-data; boundary=${encoded.boundary}` } });
      const form = await request.formData();
      const audio = form.get("audio");
      received = { type: audio.type, size: audio.size, data: JSON.parse(form.get("data")) };
      const error = resultError ?? confessionAudioError(audio);
      return Response.json(error ? { error } : { item: { id: "sample-submission" } }, { status: error ? 400 : 200 });
    } },
  };
  runInNewContext(ts.transpileModule(read("../src/lib/confession-upload.native.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module, exports: module.exports, FormData: PatchedFormData, Blob, Error,
    process: { env: { EXPO_PUBLIC_SUPABASE_URL: "https://example.invalid", EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sample-public-key" } },
    require: name => deps[name],
  });
  return { upload: module.exports.uploadConfession, requests: () => requests, cleared: () => cleared, received: () => received };
}

test("iPhone M4A aliases normalize for storage and transcription, rather than failing as oversized", () => {
  for (const type of ["audio/mp4", "audio/x-m4a", "audio/m4a", "AUDIO/X-M4A; codecs=mp4a.40.2"])
    assert.equal(confessionAudioType(type), "audio/mp4");
  for (const seconds of [10, 60, 300]) {
    const size = seconds * 128000 / 8 + 4096;
    assert.equal(confessionAudioError({ type: "audio/x-m4a", size }), null);
  }
  assert.equal(confessionAudioError({ type: "text/html", size: 100 }), "invalid_audio");
  assert.equal(confessionAudioError({ type: "", size: 100 }), "invalid_audio");
  assert.equal(confessionAudioError({ type: "audio/mp4", size: 0 }), "audio_empty");
  assert.equal(confessionAudioError({ type: "audio/mp4", size: CONFESSION_AUDIO_MAX_BYTES }), null);
  assert.equal(confessionAudioError({ type: "audio/mp4", size: CONFESSION_AUDIO_MAX_BYTES + 1 }), "audio_too_large");
});

test("native Expo File uploads reach the server without constructing a React Native Blob for short, minute and five-minute voice-sized files", async () => {
  for (const seconds of [10, 60, 300]) {
    const size = seconds * 128000 / 8 + 4096;
    const f = uploadFixture(size);
    const result = await f.upload({ action: "share", body: "", theme: "loneliness", consent: true }, "sample-audio", "sample-token");
    assert.equal(result.item.id, "sample-submission");
    assert.equal(confessionAudioType(f.received().type), "audio/mp4");
    assert.equal(f.received().size, size);
    assert.equal(f.received().data.action, "share");
    assert.equal(f.cleared(), 1);
  }
});

test("empty and oversized native recordings do not upload; server failures preserve the draft", async () => {
  for (const [size, error] of [[0, "audio_empty"], [CONFESSION_AUDIO_MAX_BYTES + 1, "audio_too_large"]]) {
    const f = uploadFixture(size);
    await assert.rejects(f.upload({}, "sample", "sample-token"), new RegExp(error));
    assert.equal(f.requests(), 0);
    assert.equal(f.cleared(), 1);
  }
  const f = uploadFixture(160000, "unavailable");
  await assert.rejects(f.upload({}, "sample", "sample-token"), /unavailable/);
  assert.equal(f.cleared(), 1);
  // Only the caller removes the protected recording after a successful share.
  assert.doesNotMatch(read("../src/lib/confession-upload.native.ts"), /removeAudio/);
});

test("format and size failures have different translated notices; the preview owns its single error", () => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read("../src/lib/confession-audio-copy.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { module, exports: module.exports });
  for (const lang of ["en", "pt", "es", "ru"]) {
    const message = module.exports.confessionAudioMessage;
    assert.notEqual(message(lang, "invalid_audio"), message(lang, "audio_too_large"));
    assert.ok(message(lang, "audio_empty"));
    assert.equal(message(lang, "unavailable"), null);
  }
  const page = read("../src/app/(tabs)/confession.tsx");
  assert.match(page, /!!error\s*&&\s*preview !== fingerprint\s*&&\s*replyPreview !== replyFingerprint\s*&&\s*\(?\s*<Notice text=\{error\}/);
});
