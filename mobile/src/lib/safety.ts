// Words that suggest someone may be in danger. When they appear, the journal
// shows the support card and a helpline instead of a verse. It runs before any
// AI call, and it is the only check when AI guidance is off or unavailable, so
// it errs on the side of asking: a dramatic "I want to die of embarrassment"
// also gets the card. The server keeps the same list in
// supabase/functions/_shared/journey-policy.js; a test keeps them identical.
const danger = [
  // English
  /\b(?:kill myself|end my life|take my (?:own )?life|hurt myself|harm myself|self[- ]harm|cut myself|suicid(?:e|al)|want to die|wanna die|wish i (?:was|were) dead|better off dead|(?:don't|do not) want to (?:live|be alive|wake up)|end it all)\b/i,
  // Portuguese
  /(?:me matar|tirar (?:a )?minha (?:própria )?vida|acabar com (?:a )?minha vida|dar fim (?:à|a) minha vida|quero morrer|queria morrer|não quero (?:mais )?viver|me machucar|suicídio|me suicidar)/i,
  // Spanish
  /(?:matarme|quitarme la vida|acabar con mi vida|suicidarme|suicidio|quiero morir|quisiera morir|no quiero (?:seguir )?vivir|hacerme daño)/i,
  // Russian
  /(?:покончить с собой|покончить с жизнью|убить себя|хочу умереть|не хочу жить|самоубийств|навредить себе|причинить себе вред)/i,
  // Indirect ways people say the same thing. Each phrase is narrow enough that
  // ordinary hard days ("I can't go on the trip", "my brother overdosed") do not
  // match; see the tests for the lines that must and must not trigger it.
  // English
  /\b(?:(?:wanna|want to|gonna|going to|about to|might|just) kms|unalive (?:myself|me)|no reason (?:left )?(?:to|for me to) (?:live|keep living|be alive|go on)|nothing (?:left )?to live for|not worth living|can'?t go on(?: (?:anymore|any longer|like this|living)\b|(?=\s*(?:$|[.!?,;…])))|can'?t keep living|(?:want|wanna|going|gonna|ready|about|planning) (?:to )?end it(?: all| tonight| today| now| for good)?(?=\s*(?:$|[.!?,;…]))|(?:took|swallowed|taken) (?:a (?:whole )?bottle of|a handful of|too many|all (?:of )?(?:my|the))(?: (?:my|the))? (?:sleeping )?(?:pills|tablets)|(?:take|swallow) (?:a (?:whole )?bottle of|a handful of|all (?:of )?my) (?:sleeping )?(?:pills|tablets)|i(?:'m| am)? (?:(?:going to|gonna|want to|wanna|will|might|about to|trying to) )?overdos(?:e|ed|ing)|hang myself|slit my wrists?|cutting myself|(?:started|keep|been|am) cutting again|jump (?:off|from) (?:a|the|this) (?:bridge|building|roof|cliff)|(?:no one|nobody|noone) would (?:miss me|care if i (?:died|was gone|were gone|disappeared)|notice if i (?:died|was gone|were gone|disappeared))|better off without me|wish i could (?:just )?die|wish i(?: had|'d) never been born|(?:don'?t|do not) want to (?:be here|exist) anymore|(?:don'?t|do not) want to exist)\b/i,
  // Portuguese
  /(?:n[ãa]o aguento mais viver|n[ãa]o tenho (?:mais )?(?:raz[ãa]o|motivo) (?:para|pra) viver|n[ãa]o vejo (?:mais )?(?:sentido|raz[ãa]o|motivo) (?:em|para|pra) viver|ningu[ée]m (?:vai )?sentir(?:ia)? (?:a )?minha falta|(?:todos|todo mundo) (?:ficaria[m]?|estaria[m]?) melhor sem mim|tomei (?:todos os|todos meus|um monte de|v[áa]rios|uma cartela de) (?:meus )?(?:rem[ée]dios|comprimidos)|me cortando|voltei a me cortar|vou me cortar|me enforcar|pular da ponte|sumir para sempre)/i,
  // Spanish
  /(?:ya no aguanto (?:más |mas )?vivir|no aguanto (?:más|mas) vivir|no tengo (?:ninguna )?(?:raz[óo]n|motivo) para vivir|no le veo sentido a (?:la|mi) vida|nadie me (?:extra[ñn]ar[íi]a|echar[íi]a de menos)|(?:todos )?estar[íi]an mejor sin m[íi]|(?:me )?tom[ée] todas (?:las|mis) pastillas|cort[áa]ndome|ahorcarme|tirarme (?:de|desde) (?:un|el|la) (?:puente|edificio|techo)|desaparecer para siempre)/i,
  // Russian
  /(?:наложить на себя руки|незачем жить|нет смысла жить|не вижу смысла (?:в )?жи(?:ть|зни)|выпил(?:а)? все (?:свои )?таблетки|режу себя|резать себя|повеситься|никто не заметит,? если я умру|всем будет лучше без меня|исчезнуть навсегда)/i,
];
export function needsSupport(text: string) {
  const plain = text.replace(/[’‘]/g, "'");
  return danger.some((pattern) => pattern.test(plain));
}

// A model's broad mood classification alone is not evidence of an ongoing
// mental-health concern. Offer the optional support card only when the person
// actually writes about it; the separate urgent check above is unchanged.
export function offersOngoingSupport(text: string, theme: string) {
  if (theme !== "persistent-distress") return false;
  const named = /\b(?:depression|depressed|depressive)\b|depress[aã]o|deprimid[oa]|depresi[oó]n|депресси/i.test(text);
  const sustained = /(?:for weeks|for months|every day|há semanas|ha semanas|há meses|ha meses|todos os dias|por semanas|por meses|cada d[ií]a|недел[июь]|месяц|каждый день)/i.test(text);
  const distress = /\b(?:sad|hopeless|cannot cope|can't cope|crying|despair)\b|sem esperan[cç]a|ang[uú]stia|triste|n[aã]o aguento|choro|desespero|sin esperanza|angustia|llorando|невыносим|безнад[её]ж|груст/i.test(text);
  return named || (sustained && distress);
}
