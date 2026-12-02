import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const ts=createRequire(import.meta.url)("typescript");
const read=p=>readFileSync(new URL("../src/"+p,import.meta.url),"utf8");
function load(path,mocks={}) {const module={exports:{}};runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module,exports:module.exports,require:n=>mocks[n],Date});return module.exports;}
const fmt=load("lib/note-format.ts");
const plain=x=>JSON.parse(JSON.stringify(x));
test("overlapping bold, underline and highlight retain the exact original text",()=>{
 let marks=fmt.toggleMark("hello world",[],0,5,"bold");
 marks=fmt.toggleMark("hello world",marks,3,9,"highlight");
 const segments=fmt.noteSegments("hello world",marks);
 assert.equal(segments.map(s=>s.text).join(""),"hello world");
 assert.deepEqual(plain(segments[1].styles),["bold","highlight"]);
 marks=fmt.toggleMark("hello world",marks,1,4,"bold");
 assert.deepEqual(plain(marks.filter(m=>m.style==="bold")),[{start:0,end:1,style:"bold"},{start:4,end:5,style:"bold"}]);
});
test("edits shift ranges outside the replacement; typed text stays plain",()=>{
 const marks=[{start:0,end:5,style:"underline"},{start:6,end:11,style:"bold"}];
 const updated=fmt.editMarks("hello world","hi world",marks);
 assert.deepEqual(plain(updated),[{start:0,end:1,style:"underline"},{start:3,end:8,style:"bold"}]);
 assert.equal(fmt.noteSegments("hi world",updated).map(s=>s.text).join(""),"hi world");
 assert.deepEqual(plain(fmt.editMarks("abc","abc",[{start:0,end:3,style:"bold"}])),[{start:0,end:3,style:"bold"}]);
});
test("Unicode selections, whitespace trimming and invalid formatting are safe",()=>{
 const trimmed=fmt.trimNote("  🙏 fé  ",[{start:2,end:7,style:"highlight"}]);
 assert.equal(trimmed.body,"🙏 fé");assert.deepEqual(plain(trimmed.formatting),[{start:0,end:5,style:"highlight"}]);
 assert.deepEqual(plain(fmt.cleanMarks("abc",[{start:-1,end:2,style:"bold"},{start:0,end:999,style:"bold"},{start:0,end:1,style:"script"}])),[]);
});
const copy=JSON.parse(read("lib/notebook-copy.json"));
const exp=load("lib/notebook-export.ts",{"./note-format":fmt,"./notebook-copy.json":copy});
test("export escapes private text and reference, preserves paragraphs and formatting",()=>{
 const html=exp.notebookHTML([{reference:'John <script>alert(1)</script>',body:'God & us\nNext line',formatting:[{start:0,end:3,style:"bold"}],updated_at:"2026-12-02T15:00:00Z"}],"en");
 assert.ok(!html.includes("<script>"));assert.ok(html.includes("&lt;script&gt;"));assert.ok(html.includes("<strong>God</strong> &amp; us\nNext line"));assert.ok(html.includes("white-space:pre-wrap"));
 assert.equal(exp.noteTimestamp("invalid","pt"),"");
});
const {studyMessages}=load("lib/study-messages.ts");
test("Ask AI sends a complete chapter within the existing per-message and total budgets",()=>{
 const context="c".repeat(17000), history=Array.from({length:6},()=>({role:"assistant",content:"a".repeat(5000)}));
 const msgs=studyMessages(context,"What changes across this chapter?",history);
 assert.ok(msgs.length<=8);assert.ok(msgs.every(m=>m.content.length<=6000));assert.ok(msgs.reduce((n,m)=>n+m.content.length,0)<=24000);
 assert.equal(msgs.slice(-5,-1).map(m=>m.content).join(""),context);
 assert.throws(()=>studyMessages("c".repeat(18001),"question",[]),/passage_too_long/);
});
test("all notebook controls are translated across the four supported languages",()=>{
 for(const lang of ["pt","es","ru"]){assert.deepEqual(Object.keys(copy[lang]).sort(),Object.keys(copy.en).sort());assert.ok(Object.values(copy[lang]).every(v=>v.trim()));}
});

test("toolbar state follows a full selection across adjacent ranges and toggle off",()=>{
 const body="hello world", marks=[{start:0,end:3,style:"bold"},{start:3,end:5,style:"bold"}];
 assert.equal(fmt.hasNoteStyle(body,marks,0,5,"bold"),true);
 assert.equal(fmt.hasNoteStyle(body,marks,0,6,"bold"),false);
 assert.equal(fmt.hasNoteStyle(body,marks,0,0,"bold"),false);
 assert.equal(fmt.hasNoteStyle(body,fmt.toggleMark(body,marks,0,5,"bold"),0,5,"bold"),false);
});
