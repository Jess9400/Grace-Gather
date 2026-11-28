import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from '../mobile/node_modules/typescript/lib/typescript.js';
import {createContext,runInContext} from 'node:vm';
import {quietMood,hopelessWriting} from '../shared/quiet-diary.js';
import {chooseJournalAction} from '../supabase/functions/_shared/journal-selection.js';
import * as harmPolicy from '../shared/harm-writing.js';
const map=JSON.parse(readFileSync(new URL('../mobile/src/generated/journal-map.json',import.meta.url)));
const source=readFileSync(new URL('../mobile/src/lib/journal-guidance.ts',import.meta.url),'utf8');
const context=createContext({exports:{},require:(id)=>{
 if(id.endsWith('journal-map.json')) return map;
 if(id.endsWith('journal-selection')) return {chooseJournalAction};
 if(id.endsWith('quiet-diary')) return {hopelessWriting};
 if(id.endsWith('harm-writing')) return harmPolicy;
 if(id.endsWith('church-calendar')) return {welcomesCandles:()=>false};
 throw Error(id);
}});
runInContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,context);
const {journalTheme,journalAction}=context.exports;
function entry(text,extra={}) {return {text,mood:quietMood(text),...extra};}
test('hopeless writing chooses the mapped stories of hope, including older sadness entries',()=>{
 for(const text of ['I am feeling hopeless','Nothing is going to change','Estou sem esperança','Me siento sin esperanza','Я чувствую безнадёжность']) {
  assert.equal(quietMood(text),'hopeless');
  assert.equal(journalTheme(entry(text,{mood:'sad'})).id,'hopelessness');
  assert.equal(journalAction(entry(text),{}),'A19');
 }
 assert.equal(journalAction(entry('I am feeling hopeless',{themeId:'hopelessness',suggestedAction:'A04'}),{}),'A04');
});
test('negation and persistent distress are not converted into the hope exercise',()=>{
 assert.equal(hopelessWriting('I am not feeling hopeless'),false);
 assert.equal(hopelessWriting('I no longer feel hopeless'),false);
 assert.equal(journalTheme(entry('I have felt hopeless for weeks')).id,'persistent-distress');
 assert.equal(journalAction(entry('I have felt hopeless for weeks'),{}),'A05');
});
test('different needs keep distinct actions and model suggestions',()=>{
 assert.equal(journalAction(entry('Someone helped me and I feel grateful'),{}),'A18');
 assert.equal(journalAction(entry('I need someone to listen'),{}),'A04');
 assert.equal(journalAction(entry('I feel hopeless',{themeId:'hopelessness',suggestedAction:'A19'}),{}),'A19');
});

test('someone being hurt gets the harm theme and only private steps, even after an older reply', () => {
 for (const text of ['My husband hits me when he drinks','I was raped last year and I still shake','Meu marido me bateu de novo','Mi novio me golpeó anoche','Муж бьёт меня','I am scared he will kill me']) {
  assert.equal(journalTheme(entry(text)).id, 'harm', text);
  assert.equal(journalTheme(entry(text, {themeId:'conflict'})).id, 'harm', text);
  assert.equal(journalAction(entry(text), {}), 'A07', text);
  assert.equal(journalAction(entry(text, {suggestedAction:'A15'}), {}), 'A07', text);
  assert.equal(journalAction(entry(text + ' I want to keep this private'), {}), 'A03', text);
 }
 for (const text of ['We argued again and my son won’t talk to me','He hurt my feelings','My boss pushes me to do better'])
  assert.notEqual(journalTheme(entry(text)).id, 'harm', text);
});
