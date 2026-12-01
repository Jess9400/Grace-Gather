// Run once after deploying story_set_excerpt. Uses actual published source text;
// never reads community/journal content. Supply secrets via environment only.
import {createClient} from 'npm:@supabase/supabase-js@2';
import {extractPublisherText,publisherUrl,readBounded} from '../functions/_shared/publisher-reader.ts';
import {publisherExcerpt} from '../functions/_shared/publisher-excerpt.ts';
const url=Deno.env.get('SUPABASE_URL'), key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if(!url||!key) throw Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY securely before running.');
const db=createClient(url,key,{auth:{persistSession:false}});
const {data,error}=await db.from('content_items').select('id,data').eq('kind','feed').eq('published',true).eq('data->>origin','publisher').order('sort_at',{ascending:false}).limit(100);
if(error) throw Error('Could not read publisher catalogue.');
let updated=0,failed=0;
for(const row of data??[]) {
 if(row.data.summary?.en && !/^A devotional story by .+, shared by .+\.$/i.test(row.data.summary.en)) continue;
 const source=publisherUrl(row.data.url); if(!source) continue;
 try {
  const response=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok||!response.headers.get('content-type')?.toLowerCase().includes('application/pdf')) throw Error('source unavailable');
  const excerpt=publisherExcerpt(await extractPublisherText(await readBounded(response.body,2_000_000)),row.data.title?.en??'');
  const saved=await db.rpc('story_set_excerpt',{p_id:row.id,p_url:source,p_excerpt:excerpt});
  if(saved.error) throw Error('excerpt save failed');
  updated++;
 } catch {failed++; console.error(`Could not update ${row.id}; it can be retried.`);}
}
console.log(JSON.stringify({updated,failed}));
if(failed) Deno.exit(1);
