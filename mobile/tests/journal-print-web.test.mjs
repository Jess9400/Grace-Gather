import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const source=ts.transpileModule(readFileSync(new URL('../src/lib/journal-files.web.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness({loadFails=false,printFails=false}={}) {
 const frames=[],events=[],timers=new Map();let seq=0;
 const document={getElementById:id=>frames.find(f=>f.id===id&&!f.removed),createElement:tag=>{
  assert.equal(tag,'iframe');const attrs={},listeners={};
  const f={style:{},attrs,listeners,setAttribute:(k,v)=>attrs[k]=v,remove:()=>{f.removed=true;},contentWindow:{addEventListener:(type,fn)=>listeners[type]=fn,focus:()=>events.push('focus'),print:()=>{events.push('print');if(printFails)throw Error('print_unavailable');}}};
  frames.push(f);return f;
 },body:{appendChild:f=>queueMicrotask(()=>loadFails?f.onerror():f.onload())}};
 const window={setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),open:()=>{throw Error('must_not_open_another_tab');}};
 const module={exports:{}};runInNewContext(source,{module,exports:module.exports,document,window,Error});
 return{print:module.exports.printJournal,frames,events,timers};
}
test('browser export prints the supplied private document in-page without a popup',async()=>{
 const h=harness();const html='<!doctype html><title>Notes</title><p><strong>Private note</strong></p>';
 await h.print(html);const frame=h.frames[0];
 assert.equal(frame.srcdoc,html);assert.equal(frame.attrs.sandbox,'allow-same-origin allow-modals');
 assert.deepEqual(h.events,['focus','print']);assert.equal(h.timers.size,0);assert.notEqual(frame.removed,true);
 frame.listeners.afterprint();assert.equal(frame.removed,true);
});
test('repeat exports replace only the previous print frame',async()=>{
 const h=harness();await h.print('first');await h.print('second');
 assert.equal(h.frames[0].removed,true);assert.equal(h.frames[1].srcdoc,'second');assert.notEqual(h.frames[1].removed,true);
});
test('load and print errors remove the private frame and reach the caller',async()=>{
 for(const options of [{loadFails:true},{printFails:true}]){
  const h=harness(options);await assert.rejects(()=>h.print('private'));
  assert.equal(h.frames[0].removed,true);assert.equal(h.timers.size,0);
 }
});
