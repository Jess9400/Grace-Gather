import { serve, admin, apiKey, json } from '../_shared/http.ts';
import { readBounded } from '../_shared/journey-policy.js';
import { qwen, aiError } from '../_shared/qwen.ts';
import { translationInput, translateBatch, likelyLanguage, translationMessages } from '../_shared/translation-policy.js';

// Text is processed only for this response. Never log or store message content.
serve(async req => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const key = req.headers.get("apikey");
  if (!key || (key !== apiKey("publishable") && key !== Deno.env.get("SUPABASE_ANON_KEY")))
    return json({error:"unauthorized"},401);
  const service = admin();
  try {
    const body = JSON.parse(await (await readBounded(req, 6000)).text());
    const request = translationInput(body);
    if (typeof body.topic !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.topic)
      || request.items.length > 6 || request.items.some((item: {source:string}) =>
        !["community_title","community_body"].includes(item.source))) throw Error("invalid_entry");
    // Only the two reviewed fields of the opening post are eligible for a card.
    const preview = body.preview === true;
    if (preview && (request.items.length !== 2 ||
      request.items.some((item: {id:string}) => item.id !== body.topic) ||
      request.items[0].source !== "community_title" || request.items[1].source !== "community_body"))
      throw Error("invalid_entry");
    const resolved = await service.rpc("shared_translation_sources", {p_topic: body.topic, p_items: request.items});
    if (resolved.error || !Array.isArray(resolved.data)) throw Error('service_not_configured');
    const sources = resolved.data;
    if (!sources.length) return json({translations: []});
    const texts: string[] = sources.map((item: {source:string;text:string}) => {
      if (!preview || item.source !== "community_body") return item.text;
      const chars = Array.from(item.text.replace(/\s+/g, " ").trim());
      if (chars.length <= 260) return chars.join("");
      const start = chars.slice(0, 260).join("");
      const end = start.lastIndexOf(" ");
      return (end > 190 ? start.slice(0, end) : start) + "…";
    });
    if(texts.reduce((n:number,text:string)=>n+text.length,0)>12000) throw Error('too_large');
    // Text already written in the reader's language is shown as written and
    // never sent to the model.
    const pending = texts.map((text, i) => likelyLanguage(text) === request.language ? -1 : i).filter(i => i >= 0);
    const result = [...texts];
    if (pending.length) {
      const reservation = await service.rpc('reserve_shared_translation');
      if (reservation.error) throw Error('service_not_configured');
      if (reservation.data !== true) throw Error('rate_limited');
      const input = {language:request.language,texts:pending.map(i => texts[i])};
      const translated = await translateBatch(input, (temperature: number, batch: typeof input) => qwen({
        model: Deno.env.get('QWEN_MODEL') || 'qwen-flash',
        enable_thinking: false, temperature, max_tokens: 6000,
        response_format: { type: 'json_object' },
        messages: translationMessages(batch),
      }));
      translated.forEach((text: string, n: number) => { result[pending[n]] = text; });
    }
    return json({ translations: sources.map((item:{id:string,source:string},i:number)=>({id:item.id,source:item.source,text:result[i]})) });
  } catch (error) { return aiError(error); }
});
