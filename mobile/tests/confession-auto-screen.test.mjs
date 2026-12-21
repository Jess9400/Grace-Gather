import test from 'node:test';
import assert from 'node:assert/strict';
import { autoScreenConfession } from '../../supabase/functions/_shared/confession-auto-screen.js';

const input = { id:'one', author:'member', created:123, kind:'confession', body:'I am feeling lonely today.', language:'en', audio:null, itemConsent:true, audioConsent:false };
const safe = JSON.stringify({publish:true,uncertain:false,flags:[],summary:'No concerns.'});
function deps(overrides={}) {
  const calls=[];
  return {calls, permission:async()=>true, transcribe:async()=>{calls.push('transcribe'); return 'I am feeling lonely today.';}, screen:async()=>{calls.push('screen'); return safe;}, approve:async()=>{calls.push('approve'); return true;}, ...overrides};
}
test('clear text is approved only after consent and safety checks', async () => {
  const d=deps(); assert.equal(await autoScreenConfession(input,d),'approved'); assert.deepEqual(d.calls,['screen','approve']);
});
test('refused or revoked permission never publishes', async () => {
  let count=0; const d=deps({permission:async()=>++count===1});
  assert.equal(await autoScreenConfession(input,d),'pending'); assert.deepEqual(d.calls,['screen']);
  const denied=deps({permission:async()=>false}); assert.equal(await autoScreenConfession(input,denied),'pending'); assert.deepEqual(denied.calls,[]);
  const noItemConsent=deps(); assert.equal(await autoScreenConfession({...input,itemConsent:false},noItemConsent),'pending'); assert.deepEqual(noItemConsent.calls,[]);
});
test('audio is not sent without its separate explicit consent', async () => {
  const d=deps(); assert.equal(await autoScreenConfession({...input,audio:{},audioConsent:false},d),'pending'); assert.deepEqual(d.calls,[]);
  const yes=deps(); assert.equal(await autoScreenConfession({...input,audio:{},audioConsent:true},yes),'approved'); assert.deepEqual(yes.calls,['transcribe','screen','approve']);
});
test('unclear, malformed, flagged, failed, or empty transcription stays pending', async () => {
  for (const d of [deps({screen:async()=>'{invalid'}),deps({screen:async()=>JSON.stringify({publish:true,uncertain:true,flags:[],summary:'Unclear'})}),deps({screen:async()=>JSON.stringify({publish:true,uncertain:false,flags:['privacy'],summary:'Contact details'})}),deps({screen:async()=>{throw Error('down');}}),deps({transcribe:async()=>''})]) {
    assert.equal(await autoScreenConfession({...input,audio:{},audioConsent:true},d),'pending'); assert.ok(!d.calls.includes('approve'));
  }
});
test('concerning words and a changed database state cannot be auto-published', async () => {
  const risky=deps(); assert.equal(await autoScreenConfession({...input,body:'My email is me@example.com'},risky),'pending'); assert.deepEqual(risky.calls,[]);
  const changed=deps({approve:async()=>false}); assert.equal(await autoScreenConfession(input,changed),'unchanged');
});
test('a safety signal found in consented audio is held and marked without passing its transcript to the marker', async () => {
  let marked;
  const d=deps({transcribe:async()=> 'I want to hurt myself', flag:async value=>{marked=value;}});
  assert.equal(await autoScreenConfession({...input,body:'',audio:{},audioConsent:true},d),'pending');
  assert.equal(marked.id,input.id); assert.equal(marked.body,''); assert.ok(!JSON.stringify(marked).includes('hurt myself'));
  assert.ok(!d.calls.includes('approve'));
});
test('a flagged model decision is held and marked for review', async () => {
  let marked=false;
  const d=deps({screen:async()=>JSON.stringify({publish:false,uncertain:false,flags:['self_harm'],summary:'Needs human review'}),flag:async()=>{marked=true;}});
  assert.equal(await autoScreenConfession(input,d),'pending'); assert.equal(marked,true); assert.ok(!d.calls.includes('approve'));
});

test('audio comfort has the same explicit consent and uncertainty holds as recorded confessions', async () => {
  const reply={...input,kind:'reply',body:'',audio:{},audioConsent:true};
  const denied=deps(); assert.equal(await autoScreenConfession({...reply,audioConsent:false},denied),'pending'); assert.deepEqual(denied.calls,[]);
  const safeReply=deps({transcribe:async()=> 'I hear you. Thank you for sharing what is on your heart.'});
  assert.equal(await autoScreenConfession(reply,safeReply),'approved');
  assert.deepEqual(safeReply.calls,['screen','approve']);
  const unclear=deps({screen:async()=>JSON.stringify({publish:false,uncertain:true,flags:['needs_context'],summary:'Needs context'})});
  assert.equal(await autoScreenConfession(reply,unclear),'pending'); assert.ok(!unclear.calls.includes('approve'));
});

test('a temporary screening outage recovers once without retranscribing audio', async () => {
  let attempts=0;
  const d=deps({screen:async()=>{if(++attempts===1) throw Error('provider_busy'); return safe;}});
  assert.equal(await autoScreenConfession({...input,audio:{},audioConsent:true},d),'approved');
  assert.equal(attempts,2);
  assert.deepEqual(d.calls,['transcribe','approve']);
});

test('a retry requires current permission and never bypasses a provider limit', async () => {
  let allowed=true, attempts=0;
  const d=deps({permission:async()=>allowed,screen:async()=>{attempts++; allowed=false; throw Error('provider_unavailable');}});
  assert.equal(await autoScreenConfession(input,d),'pending');
  assert.equal(attempts,1);
  let quota=0;
  assert.equal(await autoScreenConfession(input,deps({screen:async()=>{quota++;throw Error('rate_limited');}})),'pending');
  assert.equal(quota,1);
});

test('a recovered recording does not earn a second retry at the screening stage', async () => {
  let audio=0, screens=0;
  const d=deps({transcribe:async()=>{if(++audio===1) throw Error('provider_busy');return 'I am here to listen.';},
    screen:async()=>{screens++;throw Error('provider_busy');}});
  assert.equal(await autoScreenConfession({...input,audio:{},audioConsent:true},d),'pending');
  assert.equal(audio,2);
  assert.equal(screens,1);
  assert.ok(!d.calls.includes('approve'));
});

test('no second opinion on flagged, uncertain or malformed responses', async () => {
  for (const raw of ['invalid',JSON.stringify({publish:true,uncertain:true,flags:[],summary:'unclear'}),
    JSON.stringify({publish:false,uncertain:false,flags:['privacy'],summary:'private'})]) {
    let n=0;
    const d=deps({screen:async()=>++n===1?raw:safe});
    assert.equal(await autoScreenConfession(input,d),'pending');
    assert.equal(n,1);
    assert.ok(!d.calls.includes('approve'));
  }
});
