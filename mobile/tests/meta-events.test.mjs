import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/meta-events.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const user = {id:"private",email_confirmed_at:"2026-12-01T10:15:00Z",last_sign_in_at:"2026-12-01T10:15:00Z"};
function harness(os, granted) {
  const calls = [], exports = {};
  const sdk = {configured:true,activate:async()=>{}, registered:async(...args)=>calls.push(["register", ...args]),refreshPurchases:async()=>calls.push(["refresh"])};
  const libs = {
    expo:{requireOptionalNativeModule:()=>sdk},
    "react-native":{Platform:{OS:os},AppState:{currentState:"active",addEventListener:()=>({remove(){}})}},
    "expo-tracking-transparency":{getTrackingPermissionsAsync:async()=>({granted})},
  };
  vm.runInNewContext(js,{exports,require:key=>libs[key]});
  exports.observeAdPermission();
  return {calls,...exports};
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
test("No conversions before consent, after denial, or on web and Android", async()=>{
  for(const os of ["web","android","ios"]){
    const m=harness(os,os!=="ios");
    m.completedRegistration(user);
    await new Promise(setImmediate);
    m.completedRegistration(user);
    m.refreshAdPurchases();
    assert.deepEqual(m.calls,[]);
  }
});
