import test from 'node:test';
import assert from 'node:assert/strict';
import { confessionService } from '../../supabase/functions/_shared/confession-service.js';

test('comfort list fetches available and reserved items together without exposing authors', { timeout: 2000 }, async () => {
  let signalReserved;
  const reservedStarted = new Promise(resolve => { signalReserved = resolve; });
  const store = {
    list: async (user, language) => {
      assert.equal(user, 'listener');
      assert.equal(language, 'pt');
      await reservedStarted;
      return [{ id: 'case-1', author: 'private', body: 'private', theme: 'grief', response_type: 'listen', language: 'pt', audio_type: null }];
    },
    reserved: async user => { assert.equal(user, 'listener'); signalReserved(); return []; },
  };
  const result = await confessionService({ store, user: 'listener' }, 'list', { language: 'pt' });
  assert.deepEqual(result, { reserved: [], items: [{ id: 'case-1', theme: 'grief', responseType: 'listen', language: 'pt', hasAudio: false }] });
});

test('a listener can block an anonymous confession author without exposing identity', async () => {
  const row = { id:'case-1', kind:'confession', author:'writer', status:'approved', closed:false, claimed_by:'listener', claimed_until:Date.now()+60000 };
  const blocks = [];
  const store = {
    get: async id => id === row.id ? row : null,
    replyFor: async () => null,
    blocked: async (actor,target) => blocks.some(pair => pair[0] === actor && pair[1] === target),
    block: async (actor,target) => blocks.push([actor,target]),
  };
  const result = await confessionService({store,user:'listener'},'block',{id:row.id});
  assert.deepEqual(result, {ok:true});
  assert.deepEqual(blocks, [['listener','writer']]);
  await assert.rejects(confessionService({store,user:'listener'},'open',{id:row.id}), e => e.message === 'not_available' && e.status === 409);
});
test('a stranger cannot block via an unreserved confession', async () => {
  const row = {id:'case-1',kind:'confession',author:'writer',status:'approved',closed:false,claimed_by:'listener',claimed_until:Date.now()+60000};
  let blocked = false;
  const store = {get:async()=>row,replyFor:async()=>null,blocked:async()=>false,block:async()=>{blocked=true;}};
  await assert.rejects(confessionService({store,user:'stranger'},'block',{id:row.id}), e => e.message === 'not_found' && e.status === 404);
  assert.equal(blocked,false);
});

test('my history keeps a single row for each confession and marks where approved comfort is available', async () => {
  const rows = [
    { id: 'shared-1', kind: 'confession', author: 'member' },
    { id: 'shared-2', kind: 'confession', author: 'member' },
    { id: 'offered-1', kind: 'reply', author: 'member', parent: 'another-confession' },
  ];
  const store = {
    mine: async () => rows,
    receivedComfort: async (ids) => {
      assert.deepEqual(ids, ['shared-1', 'shared-2']);
      return ['shared-2'];
    },
  };
  const { items } = await confessionService({ store, user: 'member' }, 'mine');
  assert.deepEqual(items.map(({ id, hasApprovedComfort }) => [id, !!hasApprovedComfort]), [
    ['shared-1', false],
    ['shared-2', true],
    ['offered-1', false],
  ]);
});

test('both participants see the approved confession and comfort, with anonymous and blocked context protected', async () => {
  const original = { id: 'shared', kind: 'confession', author: 'writer', status: 'approved', body: 'A shared burden' };
  const reply = { id: 'offered', kind: 'reply', author: 'listener', parent: original.id, status: 'approved', body: 'A kind response' };
  let blocked = false;
  const store = {
    get: async (id) => [original, reply].find(row => row.id === id),
    replyFor: async () => reply,
    blocked: async () => blocked,
    thankYou: async () => ({}),
  };
  const open = (user, id) => confessionService({ store, user }, 'read', { id });

  const shared = await open('writer', original.id);
  assert.equal(shared.item.body, original.body);
  assert.equal(shared.reply.body, reply.body);
  const offered = await open('listener', reply.id);
  assert.equal(offered.original.body, original.body);
  assert.equal(offered.item.body, reply.body);
  assert.equal('author' in offered.original, false);
  await assert.rejects(open('stranger', reply.id), /not_found/);

  blocked = true;
  assert.equal((await open('listener', reply.id)).original, null);
  await assert.rejects(open('listener', original.id), /not_found/);
  blocked = false;
  original.status = 'reported';
  assert.equal((await open('listener', reply.id)).original, null);
});

function comfortFixture(parentChanges = {}, blocked = false) {
  const parent = { id: 'case-1', kind: 'confession', author: 'writer', status: 'approved', closed: false, claimed_by: 'listener', claimed_until: Date.now() + 60000, theme: 'grief', response_type: 'listen', language: 'pt', ...parentChanges };
  let saved;
  const store = {
    recent: async () => 0, get: async () => parent,
    blocked: async () => blocked,
    insert: async row => { if (saved) return false; saved = row; return true; },
  };
  const values = { id: parent.id, body: '', theme: 'faith', responseType: 'prayer', language: 'en', consent: true, audioType: 'audio/mp4' };
  return { store, values, saved: () => saved };
}
test('reserved listeners can submit audio comfort, pending review and inheriting the original language and theme', async () => {
  const f = comfortFixture();
  const result = await confessionService({store:f.store,user:'listener'},'reply',f.values);
  assert.equal(result.item.kind,'reply'); assert.equal(result.item.parent,'case-1');
  assert.equal(result.item.hasAudio,true); assert.equal(result.item.status,'pending');
  assert.equal(result.item.language,'pt'); assert.equal(result.item.theme,'grief');
  assert.ok(JSON.parse(f.saved().signals).includes('audio_review'));
  assert.equal('author' in result.item,false);
  await assert.rejects(confessionService({store:f.store,user:'listener'},'reply',f.values), /not_available/);
});
test('audio does not bypass comfort reservations, closed rooms, blocks or self-replies', async () => {
  for (const [changes, blocked, user] of [
    [{claimed_by:'other'},false,'listener'], [{claimed_until:Date.now()-1},false,'listener'],
    [{closed:true},false,'listener'], [{status:'pending'},false,'listener'],
    [{},true,'listener'], [{},false,'writer'],
  ]) {
    const f=comfortFixture(changes,blocked);
    await assert.rejects(confessionService({store:f.store,user},'reply',f.values), /not_available/);
    assert.equal(f.saved(),undefined);
  }
});
