import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/meta-events.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const user = {id:"private",email_confirmed_at:"2026-12-01T10:15:00Z",last_sign_in_at:"2026-12-01T10:15:00Z"};
function harness(os, granted) {
  const apple = [], calls = [], exports = {};
  let onState;
  const sdk = {configured:true,
    appleLaunch:async(...args)=>apple.push(["open", ...args]),
    appleRegistration:async(...args)=>apple.push(["registration", ...args]),
    activate:async()=>{}, registered:async(...args)=>{calls.push(["register", ...args]);return true;},refreshPurchases:async()=>calls.push(["refresh"])};
  const libs = {
    expo:{requireOptionalNativeModule:()=>sdk},
    "react-native":{Platform:{OS:os},AppState:{currentState:"active",addEventListener:(_,cb)=>{onState=cb;return {remove(){}}}}},
    "expo-tracking-transparency":{getTrackingPermissionsAsync:async()=>({granted})},
  };
  vm.runInNewContext(js,{exports,require:key=>libs[key]});
  exports.observeAdPermission();
  return {apple, calls, sdk, foreground:()=>onState("active"), permissions:libs["expo-tracking-transparency"], ...exports};
}
test("Meta gets only the new registration signal, never an account or login", async()=>{
  const m=harness("ios",true);
  await new Promise(setImmediate);
  m.completedRegistration({...user,is_anonymous:true});
  m.completedRegistration({...user,last_sign_in_at:"2026-12-03T12:00:00Z"});
  m.completedRegistration(null);
  assert.deepEqual(m.calls,[]);
  m.completedRegistration(user);
  m.completedRegistration(user);
  m.refreshAdPurchases();
  assert.deepEqual(m.calls,[["register"],["refresh"]]);
});
test("No Meta registration before consent, after denial, or on web and Android", async()=>{
  for(const os of ["web","android","ios"]){
    const m=harness(os,os!=="ios");
    m.completedRegistration(user);
    await new Promise(setImmediate);
    m.completedRegistration(user);
    assert.deepEqual(m.calls,[]);
    if (os !== "ios") assert.deepEqual(m.apple,[]);
  }
});

const settled = () => new Promise(setImmediate);
test("foreground recheck waits for native activation before OTP or StoreKit", async () => {
  const m = harness("ios", true);
  await settled();
  const activation = Promise.withResolvers();
  m.sdk.activate = () => activation.promise;
  m.foreground();
  m.completedRegistration(user);
  m.completedRegistration(user);
  m.refreshAdPurchases();
  await settled();
  assert.deepEqual(m.calls, []);
  activation.resolve();
  await settled();
  assert.deepEqual(m.calls, [["register"], ["refresh"]]);
  m.completedRegistration(user);
  await settled();
  assert.equal(m.calls.length, 2);
});

test("revocation or failed permission lookup cancels pending Meta registration", async () => {
  for (const fail of [false, true]) {
    const m = harness("ios", true);
    await settled();
    m.permissions.getTrackingPermissionsAsync = async () => {
      if (fail) throw Error("unavailable");
      return {granted:false};
    };
    m.foreground();
    m.completedRegistration(user);
    m.refreshAdPurchases();
    await settled();
    assert.deepEqual(m.calls, [["refresh"]]); // Local StoreKit refresh, native ATT gate.
  }
});

test("no retroactive registration on first consent or malformed timestamps", async () => {
  const m = harness("ios", true);
  m.completedRegistration(user);
  await settled();
  for (const value of [undefined, "invalid", "2026-12-03T10:15:00Z"]) {
    m.completedRegistration({...user, last_sign_in_at:value});
  }
  assert.deepEqual(m.calls, []);
});

test("Apple launch and new registration are independent of ATT and carry no identifiers", async () => {
  for (const granted of [false, true]) {
    const m = harness("ios", granted);
    await settled();
    assert.deepEqual(m.apple, [["open"]]);
    m.completedRegistration(null);
    m.completedRegistration({...user,is_anonymous:true});
    m.completedRegistration({...user,last_sign_in_at:"invalid"});
    m.completedRegistration({...user,last_sign_in_at:"2026-12-03T10:15:00Z"});
    m.completedRegistration(user);
    m.completedRegistration(user);
    await settled();
    assert.deepEqual(m.apple, [["open"], ["registration"]]);
    assert.deepEqual(m.calls, granted ? [["register"]] : []);
  }
});

test("Apple conversion values keep the highest priority and reset at postback boundaries", {skip: process.platform !== "darwin"}, async () => {
  const { spawnSync } = await import("node:child_process");
  const policy = readFileSync(new URL("../modules/meta-events/ios/Conversion.swift", import.meta.url), "utf8");
  const result = spawnSync("swift", ["-"], { encoding: "utf8", input: policy + `
precondition(Conversion.add(.open, to: 0) == 0)
precondition(Conversion.add(.registration, to: 0) == 1)
precondition(Conversion.add(.registration, to: 1) == 1)
precondition(Conversion.add(.trial, to: 1) == 2)
precondition(Conversion.add(.paid, to: 2) == 3)
precondition(Conversion.add(.open, to: 3) == 3)
precondition(Conversion.window(0) == 1)
precondition(Conversion.window(172800) == 2)
precondition(Conversion.window(604800) == 3)
precondition(Conversion.window(3024000) == nil)
` });
  assert.equal(result.status, 0, result.stderr);
});
