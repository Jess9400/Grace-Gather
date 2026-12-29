import test from 'node:test';
import assert from 'node:assert/strict';
import {confessionService as edge} from '../supabase/functions/_shared/confession-service.js';
import {confessionService as worker} from '../shared/confession-service.js';

for (const [name, service] of Object.entries({edge,worker})) {
  test(name + ' keeps ordinary lists local and combines eligible staff lists oldest first', async () => {
    const created = {en: 3, pt: 1, es: 4, ru: 2};
    const calls = [];
    const store = {
      async list(user,language) {
        assert.equal(user,'viewer');
        calls.push(language);
        return [{id: language, language, created: created[language], body:'private', author:'other',theme:'faith',response_type:'listen'}];
      },
      async reserved() { return [{id:'held',language:'es',status:'approved'}]; },
    };
    const ctx = {user:'viewer',store};
    const local = await service(ctx,'list',{language:'pt',moderator:true,role:'admin'});
    assert.deepEqual(calls,['pt']);
    assert.deepEqual(local.items.map(x=>x.language),['pt']);
    calls.length=0;
    const staff = await service({...ctx,moderator:true},'list',{language:'ru'});
    assert.deepEqual(calls.sort(),['en','es','pt','ru']);
    assert.deepEqual(staff.items.map(x=>x.language),['pt','ru','en','es']);
    assert.deepEqual(staff.reserved.map(x=>x.id),['held']);
    assert.ok(staff.items.every(x=>!('body' in x || 'author' in x)));
    await assert.rejects(service(ctx,'list',{language:'all'}),/invalid/);
  });
}
