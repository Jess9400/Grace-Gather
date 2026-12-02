import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const module={exports:{}};
const rows=[{id:'web:MRK.1.1',reference:'Mark 1:1',text:'First'},{id:'web:MRK.1.2',reference:'Mark 1:2',text:'Second'}];
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/chapter-study.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:()=>({readingLocation:id=>id.startsWith('web:MRK.1.')?{collection:'web',code:'MRK',chapter:1}:null,collections:{web:{index:{books:[{code:'MRK',name:'Mark'}]}}},chapterRows:()=>rows})});
const {chapterStudy,chapterNoteVerse}=module.exports;
test('chapter notes and verse notes have distinct keys and retain the entire selected chapter',()=>{
 const chapter=chapterStudy(rows[1]);assert.equal(chapter.id,'chapter:web:MRK.1');assert.equal(chapter.reference,'Mark 1');assert.equal(chapter.rows.length,2);assert.notEqual(chapter.id,rows[0].id);
 assert.equal(chapterNoteVerse(chapter.id),'web:MRK.1.1');assert.equal(chapterNoteVerse('web:MRK.1.1'),null);
 assert.equal(chapterStudy(null),null);assert.equal(chapterStudy({id:'unmapped-theme'}),null);
});
