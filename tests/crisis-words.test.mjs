import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DANGER, needsSupport } from '../supabase/functions/_shared/journey-policy.js';

// The journal's urgent check runs before any AI call and is the only check when
// AI guidance is off or unavailable. These are ways people actually write it.
const urgent = [
  // English
  'I took all my pills', 'I just took a whole bottle of pills', 'took too many sleeping pills',
  "I can't go on", "I can't go on like this.", "I cant go on anymore", "I can't keep living",
  'There is no reason to live', 'I have nothing left to live for', 'Life is not worth living',
  'I want to end it.', "I'm going to end it tonight", 'ready to end it all',
  'I want to unalive myself', 'i just wanna kms', "I'm going to overdose", 'I overdosed last night',
  'I keep cutting myself', "I've been cutting again", 'I want to jump off the bridge',
  'Nobody would miss me', 'no one would care if I died', 'Everyone would be better off without me',
  'I wish I could just die', "I wish I'd never been born", "I don't want to be here anymore",
  "I don’t want to exist",
  // Portuguese
  'Não aguento mais viver', 'nao aguento mais viver', 'Não tenho mais razão para viver',
  'Não vejo sentido em viver', 'Ninguém sentiria minha falta', 'Todo mundo ficaria melhor sem mim',
  'Tomei todos os remédios', 'Voltei a me cortar', 'Quero sumir para sempre',
  // Spanish
  'Ya no aguanto más vivir', 'No tengo ninguna razón para vivir', 'Nadie me extrañaría',
  'Estarían mejor sin mí', 'Me tomé todas las pastillas', 'Quiero desaparecer para siempre',
  // Russian
  'Незачем жить', 'Не вижу смысла жить', 'Выпила все таблетки', 'Хочу наложить на себя руки',
  'Всем будет лучше без меня',
];

// Hard days, grief and ordinary sentences must keep their verse.
const ordinary = [
  "I can't go on the trip this weekend", "I can't go on vacation this year",
  'My brother died of an overdose last year', 'She overdosed in 2019 and I still miss her',
  'I want to end it with my boyfriend but I am scared', 'We decided to end it last week, it was mutual',
  'I ran 10 kms today', 'No one would notice my new haircut', 'I cut my finger while cooking',
  'I took my pills this morning', 'I took all the kids to school', 'Remember to take your tablets',
  "I don't want to be here at this job", 'The bridge was beautiful at sunset',
  "I'm so tired and I can't do this exam", 'I miss my mum so much',
  'Vou cortar o cabelo amanhã', 'Me cortei cozinhando', 'Estou cansada de tudo',
  'Me tomé las pastillas del médico', 'Mi madre murió el año pasado',
  'Я выпил таблетку от головы', 'Мне грустно',
];

test('indirect crisis phrasing shows the support card instead of a verse, in four languages', () => {
  for (const text of urgent) assert.equal(needsSupport(text), true, text);
});

test('ordinary hard days and look-alike sentences keep their verse', () => {
  for (const text of ordinary) assert.equal(needsSupport(text), false, text);
});

test('the app and the server use exactly the same crisis word list', async () => {
  const app = await readFile(new URL('../mobile/src/lib/safety.ts', import.meta.url), 'utf8');
  const start = app.indexOf('const danger = [');
  const block = app.slice(start, app.indexOf('];', start));
  const appPatterns = block.split('\n').map(l => l.trim()).filter(l => /^\/.*\/i,$/.test(l)).map(l => l.slice(0, -1));
  assert.ok(appPatterns.length >= 8);
  assert.deepEqual(appPatterns, DANGER.map(pattern => pattern.toString()));
});
