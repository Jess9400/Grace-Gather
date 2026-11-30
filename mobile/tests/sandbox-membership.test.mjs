import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptsSandboxMembership } from '../../supabase/functions/_shared/sandbox-membership.js';

const tester='11111111-1111-4111-8111-111111111111';
const another='22222222-2222-4222-8222-222222222222';
test('sandbox purchases only count for the configured test account by default',()=>{
  assert.equal(acceptsSandboxMembership(tester,undefined),false);
  assert.equal(acceptsSandboxMembership(tester,'false',` ${tester}, ${another} `),true);
  assert.equal(acceptsSandboxMembership(another,'false',tester),false);
  assert.equal(acceptsSandboxMembership('',undefined,tester),false);
  assert.equal(acceptsSandboxMembership('not-a-user',undefined,'not-a-user'),false);
  assert.equal(acceptsSandboxMembership(tester,'TRUE'),false);
});
test('the existing explicit all-sandbox setting remains compatible for isolated environments',()=>{
  assert.equal(acceptsSandboxMembership(tester,'true'),true);
});
