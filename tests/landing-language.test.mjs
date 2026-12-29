import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../landing/public/_worker.js';
test('localized landing keeps the brand and links to the same language', async()=>{
 const html=await readFile(new URL('../landing/public/index.html', import.meta.url),'utf8');
 const env={ASSETS:{fetch:()=>new Response(html)}};
 for(const [country,header,query,lang,heading] of [
  ['BR','en-US','','pt','Uma igreja onde você estiver'],
  ['BR','pt-BR','?lang=es','es','Una iglesia estés donde estés'],
  ['US','ru-RU','','ru','Церковь, которая всегда с вами'],
  ['CA','fr-CA, en','','en','A church away from church']
 ]){
  const req=new Request('https://example.org/'+query,{headers:{'accept-language':header}});
  req.cf={country};
  const source=await (await worker.fetch(req,env)).text();
  assert.ok(source.includes('<h1>'+heading+'</h1>'));
  assert.ok(source.includes('Grace &amp; Gather · '+heading));
  assert.ok(source.includes('https://app.graceandgather.online/?lang='+lang));
  assert.ok(source.includes('https://app.graceandgather.online/founding-members?lang='+lang));
  assert.ok(source.includes('https://app.graceandgather.online/sign-in?lang='+lang));
  const footer = source.split('<footer>')[1].split('</footer>')[0];
  for (const platform of ['Instagram', 'TikTok', 'Facebook', 'Threads', 'YouTube']) {
    assert.equal(footer.split('>'+platform+'</a>').length, 2, platform);
  }
  assert.ok(source.includes('privacy.html#'+lang));
 }
});
