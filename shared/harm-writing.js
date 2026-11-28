// Writing that says someone is hurting, threatening or controlling the writer
// (abuse, domestic violence, sexual assault). Such an entry gets the "harm"
// theme: a protective verse, private actions only and a domestic-violence line,
// and never a verse about forgiving, reconciling or confessing one's own sin.
// The phrases name what was done to the writer, so "my boss pushes me to do
// better" or "he hurt my feelings" keep their ordinary theme.
// Source of truth: shared/harm-writing.js, copied unchanged to
// mobile/src/generated/ and supabase/functions/_shared/ (a test checks).
const HARM = [
  // English
  /\b(?:he|she|they|my (?:husband|wife|boyfriend|girlfriend|partner|fianc[ée]e?|ex|dad|father|mom|mum|mother|stepdad|stepfather|stepmom|stepmother|brother|sister|son|uncle|parents?|boss))(?: (?:always|still|often|sometimes|keeps|has|had|just|again))? (?:hits?|hitting|beats?|beat|beating|slaps?|slapped|punch(?:es|ed)?|kick(?:s|ed)|chok(?:es|ed)|strangl(?:es|ed)|shoved|rap(?:es|ed)|molest(?:s|ed)|abus(?:es|ed)|threaten(?:s|ed)(?: to (?:kill|hurt|beat))?) (?:me|us|my (?:kids|children|son|daughter))\b|\b(?:i (?:was|got|am|'m|have been|'ve been) (?:raped|sexually assaulted|assaulted|molested|abused|beaten|being abused|being hit))\b|\bdomestic (?:violence|abuse)\b|\babusive (?:husband|wife|marriage|relationship|partner|boyfriend|girlfriend|home|father|dad|mother|mom|parents?)\b|\b(?:won't|will not|doesn't|does not) let me (?:leave|go out|see (?:my )?(?:friends|family)|have (?:my own )?money|have my phone)\b|\b(?:afraid|scared|terrified) (?:that )?(?:he|she)(?:'ll| will| is going to| 's going to) (?:hurt|kill|beat) me\b|\b(?:afraid|scared|terrified) of my (?:husband|wife|boyfriend|girlfriend|partner|dad|father|mom|mother|stepdad|stepfather)\b|\b(?:not|don't feel|do not feel) safe (?:at home|in my (?:own )?home|with (?:him|her|my (?:husband|wife|boyfriend|girlfriend|partner)))\b/i,
  // Portuguese
  /\bme (?:bate|bateu|batia|agride|agrediu|espanca|espancou|estuprou|violentou|abusa|abusou|sufoca|sufocou|enforca|enforcou|empurrou|ameaça|ameaçou|ameaca|ameacou)(?![a-zà-ÿ])|\bfui (?:estuprada|estuprado|abusada|abusado|agredida|agredido|violentada|violentado|espancada|espancado)(?![a-zà-ÿ])|viol[êe]ncia dom[ée]stica|relacionamento abusivo|n[ãa]o me sinto segur[ao] (?:em casa|com ele|com ela)|(?:tenho )?medo (?:do meu|da minha) (?:marido|namorado|companheiro|esposa|namorada|companheira|pai|m[ãa]e|padrasto)|medo de que (?:ele|ela) me (?:mate|machuque|bata)|n[ãa]o me deixa (?:sair|ver (?:meus amigos|minha fam[íi]lia)|ter (?:meu )?dinheiro)/i,
  // Spanish
  /\bme (?:golpea|golpe[óo]|golpeaba|maltrata|maltrat[óo]|viol[óo]|abusa|abus[óo]|ahorca|ahorc[óo]|amenaza|amenaz[óo])(?![a-zà-ÿ])|\bfui (?:violada|violado|abusada|abusado|agredida|agredido|golpeada|golpeado)(?![a-zà-ÿ])|violencia dom[ée]stica|relaci[óo]n abusiva|no me siento segur[ao] (?:en casa|con [ée]l|con ella)|miedo (?:de|a) mi (?:esposo|marido|novio|pareja|esposa|novia|padre|madre|padrastro)|miedo de que (?:[ée]l|ella) me (?:mate|lastime|golpee)|no me deja (?:salir|ver a (?:mis amigos|mi familia)|tener (?:mi )?dinero)/i,
  // Russian
  /меня (?:бьёт|бьет|избивает|избил|избила|ударил|ударила|душит|душил|изнасиловал|насилует|домогается)|(?:бьёт|бьет|избивает|избил|ударил|душит|душил|изнасиловал) меня|меня изнасиловали|домашнее насилие|боюсь (?:своего )?(?:мужа|парня|отца|отчима)|не чувствую себя в безопасности дома|дома (?:мне )?небезопасно|не (?:выпускает|отпускает) меня из дома/i,
];
export function harmedWriting(text) {
  const plain = String(text).toLowerCase().replace(/[’‘]/g, "'");
  return HARM.some((pattern) => pattern.test(plain));
}
// The only actions offered with the harm theme: private and in the writer's
// control. Nothing public (prayer requests, testimonies, Confession, groups)
// that someone hurting them could see.
export const HARM_ACTIONS = ['A03', 'A07', 'A08', 'A09'];
