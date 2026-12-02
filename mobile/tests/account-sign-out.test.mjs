import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const source=readFileSync(new URL('../src/lib/account-sign-out.ts',import.meta.url),'utf8');
function setup(authError=null) {
  const calls=[]; const module={exports:{}};
  const cleanup=name=>async()=>{calls.push(name); if(name==='moderator') throw Error('offline');};
  runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
    module,exports:module.exports,require:name=>name==='./backend'?{requireBackend:()=>({auth:{signOut:async()=>{calls.push('signOut');return {error:authError};}}})}:{disableGatheringPush:cleanup('gathering'),disableMemberPush:cleanup('member'),disableModeratorPush:cleanup('moderator')},
  });
  return {calls,signOut:module.exports.signOutOfAccount};
}
test('sign-out unregisters all phone alert roles, still succeeds when a cleanup fails',async()=>{
  const f=setup();await f.signOut();assert.deepEqual(f.calls,['gathering','moderator','member','signOut']);
});
test('an auth failure reaches the menu so it can show retry instead of pretending sign-out succeeded',async()=>{
  const error=Error('offline');const f=setup(error);await assert.rejects(f.signOut(),error);
});
