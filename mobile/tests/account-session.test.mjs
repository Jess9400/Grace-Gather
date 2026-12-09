import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const { AuthRetryableFetchError, isAuthRetryableFetchError } = require("@supabase/supabase-js");
const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const source = ts.transpileModule(read("src/lib/account.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

function mount() {
  const states = [];
  let cursor = 0;
  let lastAttempt;
  let cleanup;
  let listener;
  let resolveSession;
  const module = { exports: {} };
  runInNewContext(source, {
    module,
    exports: module.exports,
    require(name) {
      if (name === "@supabase/supabase-js") return { isAuthRetryableFetchError };
      if (name === "./backend") return {
        backend: {
          auth: {
            getSession: () => new Promise((resolve) => { resolveSession = resolve; }),
            onAuthStateChange(callback) {
              listener = callback;
              return { data: { subscription: { unsubscribe: () => { listener = undefined; } } } };
            },
          },
        },
      };
      assert.equal(name, "react");
      return {
        useState(initial) {
          const index = cursor++;
          if (!(index in states)) states[index] = initial;
          return [states[index], (next) => {
            states[index] = typeof next === "function" ? next(states[index]) : next;
          }];
        },
        useEffect(effect, [attempt]) {
          if (lastAttempt === attempt) return;
          cleanup?.();
          lastAttempt = attempt;
          cleanup = effect();
        },
      };
    },
  });
  return {
    render() {
      cursor = 0;
      return module.exports.useAccountSession();
    },
    emit: (event, session) => listener(event, session),
    async resolve(data, error = null) {
      resolveSession({ data: { session: data }, error });
      await Promise.resolve();
    },
  };
}

test("failed session refresh shows retry and a successful retry restores sign-in", async () => {
  const account = mount();
  assert.equal(account.render().signedIn, null);
  account.emit("INITIAL_SESSION", null);
  await account.resolve(null, new AuthRetryableFetchError("Offline", 503));
  const offline = account.render();
  assert.equal(offline.signedIn, null);
  assert.equal(offline.unavailable, true);

  offline.retry();
  assert.equal(account.render().unavailable, false);
  await account.resolve({ user: { id: "test-reader" } });
  assert.equal(account.render().signedIn, true);

  account.emit("SIGNED_OUT", null);
  assert.equal(account.render().signedIn, false);
});

test("an absent saved session prompts sign-in and a newer auth event takes precedence", async () => {
  const absent = mount();
  absent.render();
  await absent.resolve(null);
  assert.equal(absent.render().signedIn, false);
  assert.equal(absent.render().unavailable, false);

  const refreshed = mount();
  refreshed.render();
  refreshed.emit("TOKEN_REFRESHED", { user: { id: "test-reader" } });
  await refreshed.resolve(null, new AuthRetryableFetchError("Offline", 503));
  assert.equal(refreshed.render().signedIn, true);
  assert.equal(refreshed.render().unavailable, false);
});

test("the app and calendar offer retry before their sign-in fallback", () => {
  const layout = read("src/app/_layout.tsx");
  assert.ok(layout.indexOf("if (sessionUnavailable)") < layout.indexOf("guard={signedIn}"));
  assert.match(layout, /onPress=\{retrySession\}/);
  const calendar = read("src/app/my-calendar.tsx");
  assert.match(calendar, /result\?\.error && !isAuthSessionMissingError\(result.error\)/);
  assert.ok(calendar.indexOf('tr("Could not load your calendar.")') < calendar.indexOf('tr("Sign in to see your calendar.")'));
});

test("an action does not ask the server who is signed in before it runs", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/lib/backend.ts", import.meta.url), "utf8");
  const fn = source.slice(source.indexOf("export async function requireUser"));
  assert.match(fn, /await client\.auth\.getSession\(\);/);
  assert.match(fn, /const user = data\.session\?\.user;/);
  assert.doesNotMatch(fn, /auth\.getUser\(/, "no extra network trip in front of every tap");
  assert.match(fn, /if \(error \|\| !user\)\s+throw new Error\("Sign in to take part in the community\."\);/);
});
