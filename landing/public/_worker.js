// English source text maps to Portuguese, Spanish and Russian.
const words = {
  "Founding membership": ["Membro fundador", "Miembro fundador", "Участник-основатель"],
  "Sign in": ["Entrar", "Iniciar sesión", "Войти"],
  "A church away from church": [
    "Uma igreja onde você estiver",
    "Una iglesia estés donde estés",
    "Церковь, которая всегда с вами"
  ],
  "Wherever you are tonight, there is a light left on for you.": [
    "Onde quer que você esteja esta noite, há uma luz acesa para você.",
    "Estés donde estés esta noche, hay una luz encendida para ti.",
    "Где бы вы ни были сегодня вечером, здесь для вас горит свет."
  ],
  "A church you carry with you, for the days you can&rsquo;t get to your own.": [
    "Leve a igreja com você nos dias em que não puder ir à sua.",
    "Lleva la iglesia contigo los días que no puedas ir a la tuya.",
    "Возьмите церковь с собой в те дни, когда не получается прийти в свой храм."
  ],
  "Download on the App Store": [
    "Baixar na App Store",
    "Descargar en App Store",
    "Скачать в App Store"
  ],
  "Open the web app": [
    "Abrir no navegador",
    "Abrir en el navegador",
    "Открыть в браузере"
  ],
  "Scroll to walk closer": [
    "Role para se aproximar",
    "Desliza para acercarte",
    "Прокрутите, чтобы подойти ближе"
  ],
  "Whoever you are": [
    "Seja quem você for",
    "Seas quien seas",
    "Кто бы вы ни были"
  ],
  "If you are far from a church.": [
    "Se você está longe de uma igreja.",
    "Si estás lejos de una iglesia.",
    "Если до церкви далеко."
  ],
  "If you want to come back.": [
    "Se quer voltar.",
    "Si quieres volver.",
    "Если хочется вернуться."
  ],
  "If you are looking for answers.": [
    "Se procura respostas.",
    "Si buscas respuestas.",
    "Если вы ищете ответы."
  ],
  "There is a place for you here": [
    "Aqui há lugar para você",
    "Aquí hay un lugar para ti",
    "Здесь есть место для вас"
  ],
  "Come as you are": [
    "Venha como está",
    "Ven tal como eres",
    "Приходите как есть"
  ],
  "Inside, people pray for one another, without judgement.": [
    "Aqui, as pessoas oram umas pelas outras, sem julgamentos.",
    "Aquí oramos unos por otros, sin juzgar.",
    "Здесь молятся друг за друга без осуждения."
  ],
  "Step inside": [
    "Entrar",
    "Entrar",
    "Войти"
  ],
  "Inside": [
    "Por dentro",
    "Por dentro",
    "Что внутри"
  ],
  "Everything a church gives you, in your pocket": [
    "Tudo o que a igreja oferece, no seu bolso",
    "Todo lo que te ofrece la iglesia, en tu bolsillo",
    "Всё, что даёт церковь, у вас в кармане"
  ],
  "A place to speak to God, a Bible that explains itself, people who pray for you, and a calendar that keeps the year holy.": [
    "Um espaço para falar com Deus, uma Bíblia com explicações, pessoas que oram por você e um calendário para acompanhar o ano litúrgico.",
    "Un lugar para hablar con Dios, una Biblia con explicaciones, personas que oran por ti y un calendario para seguir el año litúrgico.",
    "Место для беседы с Богом, Библия с пояснениями, люди, которые молятся о вас, и церковный календарь."
  ],
  "Talk to God": [
    "Fale com Deus",
    "Habla con Dios",
    "Разговор с Богом"
  ],
  "Write to God. A verse answers.": [
    "Escreva para Deus. Receba um versículo.",
    "Escribe a Dios. Recibe un versículo.",
    "Напишите Богу. В ответ придёт стих из Библии."
  ],
  "Begin with &ldquo;Dear God&rdquo; and write whatever is on your heart. When you finish, you are given one verse chosen for what you wrote, with a few words on why.": [
    "Comece com “Querido Deus” e escreva o que está no seu coração. Ao terminar, você recebe um versículo escolhido para o que escreveu e uma breve explicação.",
    "Empieza con «Querido Dios» y escribe lo que llevas en el corazón. Al terminar, recibirás un versículo elegido para ti y una breve explicación.",
    "Начните со слов «Дорогой Боже» и напишите, что у вас на сердце. В ответ вы получите стих, подобранный по вашему письму, с коротким пояснением."
  ],
  "If the same weight comes back tomorrow, the verse changes and walks on with you.": [
    "Se amanhã a mesma preocupação voltar, outro versículo vai acompanhar você.",
    "Si mañana vuelve la misma preocupación, otro versículo te acompañará.",
    "Если завтра вернётся та же тревога, с вами будет уже другой стих."
  ],
  "Bible study": [
    "Estudo bíblico",
    "Estudio bíblico",
    "Изучение Библии"
  ],
  "The Bible, gently explained": [
    "A Bíblia explicada com carinho",
    "La Biblia explicada con sencillez",
    "Понятные объяснения Библии"
  ],
  "Open any verse three ways: simply, in depth, and through the questions of faith. The notes draw on centuries of Christian teaching and show their sources.": [
    "Explore cada versículo de três formas. Leia uma explicação simples, aprofunde-se ou veja questões de fé. As notas se baseiam em séculos de ensinamentos cristãos e citam as fontes.",
    "Explora cada versículo con una explicación sencilla, un estudio en profundidad o preguntas de fe. Las notas recogen siglos de enseñanza cristiana y citan sus fuentes.",
    "У каждого стиха есть простое объяснение, подробный разбор и вопросы веры. В примечаниях собраны христианские учения разных веков со ссылками на источники."
  ],
  "Six Bibles in four languages, chosen to suit your tradition.": [
    "Seis Bíblias em quatro idiomas, de acordo com a sua tradição.",
    "Seis Biblias en cuatro idiomas, según tu tradición.",
    "Шесть изданий Библии на четырёх языках с учётом вашей традиции."
  ],
  "Prayer": [
    "Oração",
    "Oración",
    "Молитва"
  ],
  "Pray, and be prayed for": [
    "Ore e receba orações",
    "Ora y deja que oren por ti",
    "Молитесь и принимайте молитвы других"
  ],
  "Ask for a prayer and others will pray it with you. Light a candle for someone you love.": [
    "Faça um pedido de oração e outras pessoas vão orar com você. Acenda uma vela por alguém que você ama.",
    "Pide una oración y otros orarán contigo. Enciende una vela por alguien a quien amas.",
    "Попросите о молитве, и другие помолятся вместе с вами. Поставьте свечу за близкого человека."
  ],
  "In the quiet room you can share what is heavy, under your own name or none, and receive comfort instead of judgement.": [
    "Na sala de silêncio, compartilhe o que pesa no coração, com seu nome ou em anonimato, e encontre acolhimento sem julgamentos.",
    "En la sala de silencio puedes compartir lo que te pesa, con tu nombre o de forma anónima, y recibir consuelo sin juicios.",
    "В тихой комнате можно рассказать о том, что тяготит, под своим именем или анонимно, и получить поддержку без осуждения."
  ],
  "Gather": [
    "Encontros",
    "Encuentros",
    "Встречи"
  ],
  "Gather when you can": [
    "Participe quando puder",
    "Participa cuando puedas",
    "Приходите, когда сможете"
  ],
  "Join small gatherings by voice, talk with others who feel what you feel, and follow the holy days of your church&rsquo;s year.": [
    "Participe de encontros por áudio em pequenos grupos, converse com quem se sente como você e acompanhe as datas sagradas da sua igreja.",
    "Únete a pequeños encuentros de voz, conversa con quienes sienten lo mismo que tú y sigue las celebraciones de tu iglesia.",
    "Общайтесь голосом в небольших группах, беседуйте с теми, кто разделяет ваши чувства, и следите за праздниками своей церкви."
  ],
  "Your tradition": [
    "Sua tradição",
    "Tu tradición",
    "Ваша традиция"
  ],
  "The church you walk into is your own": [
    "Entre na sua igreja",
    "Entra en tu propia iglesia",
    "Войдите в свою церковь"
  ],
  "Catholic, Orthodox or Protestant: the church, its prayers and its Bible follow the tradition you choose.": [
    "Católica, ortodoxa ou protestante. A igreja, as orações e a Bíblia seguem a tradição que você escolher.",
    "Católica, ortodoxa o protestante. La iglesia, las oraciones y la Biblia siguen la tradición que elijas.",
    "Католическая, православная или протестантская. Облик церкви, молитвы и Библия соответствуют выбранной вами традиции."
  ],
  "Catholic": [
    "Católica",
    "Católica",
    "Католическая"
  ],
  "Orthodox": [
    "Ortodoxa",
    "Ortodoxa",
    "Православная"
  ],
  "Protestant": [
    "Protestante",
    "Protestante",
    "Протестантская"
  ],
  "Open day and night": [
    "Aberta dia e noite",
    "Abierta día y noche",
    "Открыто круглосуточно"
  ],
  "There are no service times. Come at three in the morning if that is when you need it.": [
    "Não há horário marcado. Se precisar, venha às três da manhã.",
    "No hay horarios fijos. Ven a las tres de la mañana si lo necesitas.",
    "Здесь нет расписания. Приходите даже в три часа ночи, если вам это нужно."
  ],
  "No one keeps score": [
    "Ninguém fica contando",
    "Nadie lleva la cuenta",
    "Никто не ведёт счёт"
  ],
  "Nobody counts how often you come or asks why you stayed away.": [
    "Ninguém conta suas visitas ou pergunta por que você se afastou.",
    "Nadie cuenta tus visitas ni pregunta por qué te alejaste.",
    "Никто не считает ваши визиты и не спрашивает, почему вас долго не было."
  ],
  "What you write is yours": [
    "O que você escreve é seu",
    "Lo que escribes es tuyo",
    "Ваши записи принадлежат вам"
  ],
  "Your journal is private to you. Guidance from AI is optional and you can leave it off.": [
    "Seu diário é privado. As orientações por IA são opcionais e podem ficar desativadas.",
    "Tu diario es privado. La orientación con IA es opcional y puedes dejarla desactivada.",
    "Ваш дневник личный. Подсказки ИИ можно не включать."
  ],
  "The door is open": [
    "A porta está aberta",
    "La puerta está abierta",
    "Дверь открыта"
  ],
  "Come in and rest a while.": [
    "Entre e descanse um pouco.",
    "Entra y descansa un rato.",
    "Заходите и немного отдохните."
  ],
  "Support": [
    "Suporte",
    "Ayuda",
    "Помощь"
  ],
  "Privacy": [
    "Privacidade",
    "Privacidad",
    "Конфиденциальность"
  ],
  "Terms": [
    "Termos",
    "Condiciones",
    "Условия"
  ],
  "Write to us": [
    "Fale conosco",
    "Escríbenos",
    "Напишите нам"
  ],
  "The journal in the app: a cream page that begins &ldquo;Dear God&rdquo;": [
    "Diário aberto em uma página que começa com “Querido Deus”",
    "Diario abierto en una página que empieza con «Querido Dios»",
    "Страница дневника со словами «Дорогой Боже»"
  ],
  "A verse in the app, John 14:27, with three ways to study it: Simple, Deeper and Theology": [
    "João 14:27 com três formas de estudo",
    "Juan 14:27 con tres formas de estudio",
    "Три способа изучить стих Иоанна 14:27"
  ],
  "The church in the app, with the choices Talk to God, Request a prayer and Light a candle": [
    "Igreja com opções de oração e vela",
    "Iglesia con opciones de oración y velas",
    "Церковь с возможностью помолиться и поставить свечу"
  ],
  "The gatherings calendar in the app, with holy days marked": [
    "Calendário de encontros e dias santos",
    "Calendario de encuentros y fiestas religiosas",
    "Календарь встреч и церковных праздников"
  ],
  "The Catholic church in the app: a stone nave with a stained-glass window and an altar": [
    "Igreja católica com vitral e altar",
    "Iglesia católica con vidriera y altar",
    "Католический храм с витражом и алтарём"
  ],
  "The Orthodox church in the app: a painted dome, a golden iconostasis and candle stands": [
    "Igreja ortodoxa com cúpula e iconostase",
    "Iglesia ortodoxa con cúpula e iconostasio",
    "Православный храм с куполом и иконостасом"
  ],
  "The Protestant church in the app: a bright timber hall with a plain cross": [
    "Igreja protestante com uma cruz simples",
    "Iglesia protestante con una cruz sencilla",
    "Протестантская церковь с простым крестом"
  ],
  "Grace &amp; Gather, back to the top": [
    "Grace &amp; Gather, voltar ao início",
    "Grace &amp; Gather, volver al inicio",
    "Grace &amp; Gather, к началу"
  ],
  "Download Grace &amp; Gather on the App Store": [
    "Baixar Grace &amp; Gather na App Store",
    "Descargar Grace &amp; Gather en App Store",
    "Скачать Grace &amp; Gather в App Store"
  ],
  "A walk at night toward a lit church": [
    "Caminhada à noite até uma igreja iluminada",
    "Paseo nocturno hacia una iglesia iluminada",
    "Вечерняя прогулка к освещённой церкви"
  ],
  "Available in four languages": [
    "Disponível em quatro idiomas",
    "Disponible en cuatro idiomas",
    "Доступно на четырёх языках"
  ],
  "The Grace &amp; Gather emblem: a small chapel at night with a lit door": [
    "Símbolo do Grace &amp; Gather, uma capela iluminada",
    "Emblema de Grace &amp; Gather, una capilla iluminada",
    "Эмблема Grace &amp; Gather с освещённой часовней"
  ],
  "Social media": [
    "Redes sociais",
    "Redes sociales",
    "Социальные сети"
  ],
  "Support and policies": [
    "Suporte e políticas",
    "Ayuda y políticas",
    "Помощь и правила"
  ],
  "A place to pray, read and be among people who will not judge you, open day and night, wherever you are.": [
    "Um lugar para orar, ler e encontrar acolhimento sem julgamentos, aberto dia e noite, onde você estiver.",
    "Un lugar para orar, leer y sentirte en compañía sin juicios, abierto día y noche estés donde estés.",
    "Место для молитвы, чтения и общения без осуждения, открытое днём и ночью, где бы вы ни были."
  ]
};

const supported = ["pt", "es", "ru", "en"];
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Keep links from older releases working without serving the site or
    // static assets from a workers.dev origin.
    if (url.hostname.endsWith(".workers.dev")) {
      if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
      url.protocol = "https:";
      url.hostname = "www.graceandgather.online";
      url.port = "";
      return Response.redirect(url.href, 308);
    }
    if (url.pathname !== "/" || !["GET", "HEAD"].includes(request.method)) return env.ASSETS.fetch(request);
    const choice = url.searchParams.get("lang");
    const browser = (request.headers.get("accept-language") || "").toLowerCase()
      .split(",").map(value => value.trim().split(/[-;]/)[0]).find(code => supported.includes(code));
    const lang = supported.includes(choice) ? choice : request.cf?.country === "BR" ? "pt" : browser || "en";
    const index = supported.indexOf(lang);
    const page = await env.ASSETS.fetch(new URL("/", url.origin).href);
    if (!page.ok) return page;
    let html = (await page.text()).replace('<html lang="en">', '<html lang="' + (lang === "pt" ? "pt-BR" : lang) + '">');
    if (lang !== "en") {
      // Replace whole authored strings, longest first so metadata and alt
      // text are handled before headings with the same words.
      for (const key of Object.keys(words).sort((a,b) => b.length - a.length)) {
        const text = words[key][index];
        html = key === "Gather" ? html.replaceAll(">Gather<", ">" + text + "<") : html.replaceAll(key, text);
      }
    }
    html = html.replaceAll('href="https://app.graceandgather.online/"',
      'href="https://app.graceandgather.online/?lang=' + lang + '"')
      .replaceAll('href="https://app.graceandgather.online/sign-in"', 'href="https://app.graceandgather.online/sign-in?lang=' + lang + '"')
      .replaceAll('href="https://app.graceandgather.online/founding-members"', 'href="https://app.graceandgather.online/founding-members?lang=' + lang + '"')
      .replace(/href="(privacy|terms).html"/g, 'href="$1.html#' + lang + '"')
      .replace(/<span lang="(en|pt|es|ru)">([^<]+)<\/span>/g, '<a href="?lang=$1" lang="$1">$2</a>');
    const headers = new Headers(page.headers);
    for (const key of ["content-length","content-encoding","etag","last-modified"]) headers.delete(key);
    headers.set("Cache-Control","private, no-store");
    return new Response(request.method === "HEAD" ? null : html, { headers });
  },
};
