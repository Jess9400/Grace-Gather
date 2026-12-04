import { serve, identity, json } from '../_shared/http.ts';
import { readBounded } from '../_shared/journey-policy.js';
import { qwen, aiError } from '../_shared/qwen.ts';
import { translationInput, translationOutput, likelyLanguage, languageNames, translationSystemPrompt } from '../_shared/translation-policy.js';

// Text is processed only for this response. Never log or store message content.
serve(async req => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const { user, service, client } = await identity(req);
  try {
    const request = translationInput(JSON.parse(await (await readBounded(req, 60000)).text()));
    const resolved = await client.rpc('ai_translation_sources', {p_items: request.items});
    if (resolved.error || !Array.isArray(resolved.data)) throw Error('service_not_configured');
    const sources = resolved.data;
    if (!sources.length) return json({translations: []});
    const texts: string[] = sources.map((item: {text:string}) => item.text);
    if(texts.reduce((n:number,text:string)=>n+text.length,0)>12000) throw Error('too_large');
    // Text already written in the reader's language is shown as written and
    // never sent to the model.
    const pending = texts.map((text, i) => likelyLanguage(text) === request.language ? -1 : i).filter(i => i >= 0);
    const result = [...texts];
    if (pending.length) {
      const reservation = await service.rpc('reserve_translation', { p_user: user.id });
      if (reservation.error) throw Error('service_not_configured');
      if (reservation.data !== true) throw Error('rate_limited');
      const input = {language:request.language,texts:pending.map(i => texts[i])};
      const raw = await qwen({
        model: Deno.env.get('QWEN_MODEL') || 'qwen-flash',
        enable_thinking: false, temperature: 0, max_tokens: 6000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: translationSystemPrompt },
          { role: 'user', content: JSON.stringify({language:languageNames[request.language as keyof typeof languageNames],texts:input.texts}) },
        ],
      });
      translationOutput(raw, input).forEach((text: string, n: number) => { result[pending[n]] = text; });
    }
    return json({ translations: sources.map((item:{id:string,source:string},i:number)=>({id:item.id,source:item.source,text:result[i]})) });
  } catch (error) { return aiError(error); }
});
