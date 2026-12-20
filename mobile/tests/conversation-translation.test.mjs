import test from "node:test";
import assert from "node:assert/strict";
import {
  translationInput,
  translationOutput,
} from "../../supabase/functions/_shared/translation-policy.js";

test("translation accepts a bounded batch for a supported app language", () => {
  const item = {source:"comment", id:"00000000-0000-0000-0000-000000000001"};
  assert.deepEqual(translationInput({language:"pt",items:[item]}),{language:"pt",items:[item]});
  const input = {language:"pt",texts:["Hello", "How are you?"]};
  assert.deepEqual(
    translationOutput(
      JSON.stringify({ translations: ["Olá", "Como você está?"] }),
      input,
    ),
    ["Olá", "Como você está?"],
  );
});
test("translation rejects malformed, oversized or mismatched content", () => {
  const item = {source:"comment", id:"00000000-0000-0000-0000-000000000001"};
  assert.throws(() => translationInput({ language: "xx", items:[item] }));
  assert.throws(() => translationInput({ language: "pt", texts: ["unverified private text"] }));
  assert.throws(() => translationInput({ language: "pt", items:[{...item,source:"unknown"}] }));
  assert.throws(() => translationInput({ language: "pt", items:Array(13).fill(item) }));
  const input = {language:"pt",texts:["Hi", "Bye"]};
  assert.throws(() => translationOutput('{"translations":["Oi"]}', input));
  assert.throws(() => translationOutput('{"translations":["Oi", ""]}', input));
  assert.throws(() => translationOutput("not json", input));
});

test("text already in the reader's language is shown as written, never re-translated", async () => {
  const { likelyLanguage, languageNames, translationSystemPrompt } = await import(
    "../../supabase/functions/_shared/translation-policy.js"
  );
  // The reported case: an English reader saw their English discussion in Spanish.
  const texts = [
    "Christian Expats",
    "Share difficulties about life abroad, support each other",
    "Sometimes I feel lonely. So difficult to find Christian friends abroad.",
    "Hello",
  ];
  assert.equal(likelyLanguage(texts[1]), "en");
  assert.equal(likelyLanguage(texts[2]), "en");
  // Too short to tell: left to the model, which must name the source language.
  assert.equal(likelyLanguage(texts[0]), null);
  assert.equal(likelyLanguage(texts[3]), null);
  const wrong = JSON.stringify({
    translations: [
      "Expatriados Cristianos",
      "Compartir dificultades sobre la vida en el extranjero, apoyarnos mutuamente",
      "A veces siento soledad. Tan difícil encontrar amigos cristianos fuera del país.",
      "Hola",
    ],
    languages: ["en", "en", "en", "en"],
  });
  assert.deepEqual(translationOutput(wrong, { language: "en", texts }), texts);
  // Even without the languages list, a reply that is clearly Spanish is refused.
  const unlabelled = JSON.stringify({ translations: JSON.parse(wrong).translations });
  const kept = translationOutput(unlabelled, { language: "en", texts });
  assert.equal(kept[1], texts[1]);
  assert.equal(kept[2], texts[2]);
  // A real translation still goes through.
  assert.deepEqual(
    translationOutput(
      JSON.stringify({ translations: ["Olá, como você está?"], languages: ["en"] }),
      { language: "pt", texts: ["Hello, how are you?"] },
    ),
    ["Olá, como você está?"],
  );
  assert.equal(likelyLanguage("Às vezes eu me sinto sozinha, mas Deus está comigo."), "pt");
  assert.equal(likelyLanguage("A veces me siento sola, pero Dios está conmigo."), "es");
  assert.equal(likelyLanguage("Иногда мне одиноко, но Бог со мной."), "ru");
  // The model is given the language by name, not a two-letter code.
  assert.equal(languageNames.en, "English");
  assert.match(translationSystemPrompt, /exactly unchanged/);
  assert.match(translationSystemPrompt, /languages array/);
});

test("a wrong source label cannot hide a translated story or its comments", async () => {
  const { translationMessages } = await import("../../supabase/functions/_shared/translation-policy.js");
  const input = { language: "pt", texts: [
    "Can you forgive someone and never speak to them again?",
    "I lost my job and she kept her job.\n\nI miss her but I cannot trust her.",
    "You can forgive her and still take your time.",
    "Eu também acho que você pode perdoar.",
    "Hi",
  ] };
  const translations = [
    "Você pode perdoar alguém e nunca mais falar com essa pessoa?",
    "Perdi meu emprego e ela ficou com o dela.\n\nSinto falta dela, mas não confio nela.",
    "Você pode perdoar e também ir no seu tempo.",
    "Você também pode perdoar.",
    "Olá",
  ];
  const raw = JSON.stringify({ languages: ["en", "pt", "pt-BR", "en", "pt"], translations });
  assert.deepEqual(translationOutput(raw, input), [...translations.slice(0, 3), ...input.texts.slice(3)]);
  assert.match(translationMessages(input)[0].content, /Brazilian Portuguese/);
});

test("a malformed batch gets one retry, other errors propagate immediately", async () => {
  const { translateBatch } = await import("../../supabase/functions/_shared/translation-policy.js");
  const input = { language: "pt", texts: ["Hello", "Thank you"] };
  let calls = 0;
  const result = await translateBatch(input, async () => ++calls === 1
    ? '{"translations":["Olá"]}' : '{"translations":["Olá","Obrigada"]}');
  assert.deepEqual(result, ["Olá", "Obrigada"]);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(translateBatch(input, async () => { calls++; return "invalid"; }), /invalid_model_response/);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(translateBatch(input, async () => { calls++; throw Error("provider_busy"); }), /provider_busy/);
  assert.equal(calls, 1);
});

test("broken mixed feeds retry in smaller groups and preserve order", async () => {
  const { translateBatch } = await import("../../supabase/functions/_shared/translation-policy.js");
  const input = {language:"pt", texts:["one","two","three","four","five"]};
  const sizes = [];
  const result = await translateBatch(input, async (_, batch) => {
    sizes.push(batch.texts.length);
    return batch === input ? "null" : JSON.stringify({translations:batch.texts.map(t => "pt-"+t)});
  });
  assert.deepEqual(sizes,[5,3,2]);
  assert.deepEqual(result,input.texts.map(t => "pt-"+t));
});

test("the Portuguese feed keeps later translations when one batch fails and retries only transient errors", async () => {
  const {readFileSync} = await import("node:fs");
  const {runInNewContext} = await import("node:vm");
  const {default: ts} = await import("typescript");
  const source = readFileSync(new URL("../src/lib/conversation-translations.ts",import.meta.url),"utf8");
  const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const calls = [], updates = [], api = {};
  const react = {
    useRef: current => ({current}),
    useState: initial => [initial, value => updates.push(value)],
    useEffect: effect => effect(),
  };
  const invoke = async (_, {body:{items,language}}) => {
    const id = items[0].id;
    calls.push([id,language]);
    if (id === "0") return {error:{context:{status:403}}};
    if (id === "6" && calls.filter(([key]) => key === id).length === 1)
      return {error:{context:{status:502}}};
    return {data:{translations:items.map(item => ({...item,text:"Olá"}))}};
  };
  runInNewContext(code, {exports:api, setTimeout:fn => fn(), require:id => id === "react" ? react : {backend:{functions:{invoke}}}});
  api.useConversationTranslations(Array.from({length:19},(_,i)=>({id:"body:"+i,reference:String(i),source:"community_body",text:"Hello"})),"pt");
  await new Promise(setImmediate);
  assert.deepEqual(calls.map(([id]) => id), ["0","6","12","6","18"]);
  assert.ok(calls.every(([,language])=>language==="pt"));
  const result = updates.filter(value => value.translations).at(-1).translations;
  assert.equal(Object.keys(result).length,13);
  assert.equal(result["body:18"],"Olá");
  assert.equal(api.translationCopy("pt","original"),"Ver original");
});
