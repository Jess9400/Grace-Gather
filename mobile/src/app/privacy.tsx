import { journalCopy } from "../lib/journal-library-copy";
import {
  Screen,
  Heading,
  Body,
  Card,
  Subheading,
  External,
} from "../components/quiet-ui";
import { useApp } from "../lib/state";
import { copy } from "../lib/content";
import { label } from "../lib/labels";
const policy = {
  en: [
    [
      "Google Ads measurement on iPhone",
      "From version 1.0.6, when you allow tracking and share usage data, Google Analytics for Firebase uses an app instance identifier, device and network information, app activity, first opens, registrations, trials and paid subscription events including amount and currency to measure Google Ads. Ad personalization is off. We do not send Google your email, prayers, journal, messages or religious preferences. Turn this off in Profile under usage sharing or in iPhone tracking settings.",
    ],
    [
      "Optional iPhone ad measurement",
      "From version 1.0.6, with tracking permission, TikTok receives device identifiers and app events (installs, opens, registrations, trials and paid subscriptions including amount and currency) for ad measurement. From version 1.0.5, with tracking permission, the Meta SDK shares device and advertising identifiers, network information, activation, registration, trial and paid subscription events with Meta, including price and currency. Meta can link activity across apps and sites to measure and optimize ads. We never send Meta your account ID, email, religious preferences, prayers, journal or messages. You can decline or change this in iPhone Settings under Privacy & Security, Tracking. The app works either way.",
    ],
    [
      "Membership and temporary reply copies",
      "For App Store subscriptions, Apple processes the payment and RevenueCat helps us verify access using your account identifier, purchase records, subscription status and expiry. We do not receive your full payment-card details or send your journal text to RevenueCat. To prevent duplicate charges to your allowance when a reply is retried, Supabase temporarily stores a generated reply and a hashed request identifier with usage records. Journal reply copies expire at the next daily reset (midnight in your time zone); study reply copies expire at the next calendar-month reset (midnight on the first, in your time zone). Scheduled cleanup runs hourly, normally removing expired copies within a day of that reset; an outage can delay it. Saved journal entries and study notes are separate and are not deleted by this cleanup. Deleting your account removes its temporary reply and usage records. Separate AI-provider retention is described above.",
    ],
    [
      "Retention and deletion",
      "Journal entries and conversations stay in your account until you delete them. Deleted items can be recovered for 30 days; cleanup runs when the app is open, so removal may take longer. If you enable automatic conversation cleanup, its timing and advance notice are shown in the app. Separate device copies and exports remain until you remove them. When you use an AI feature, the AI provider normally retains requests and responses for up to 30 days; legal or security requirements may require longer retention. Deleting content in the app does not immediately remove requests already sent to the AI provider. Backup copies, if created, follow their own retention schedule.",
    ],
    [
      "Services we use",
      "Grace & Gather is operated by Jessica Nascimento, an individual. Depending on the features you use, Apple supports sign-in and notifications, Expo helps deliver push notifications, Resend may send emails, LiveKit provides audio gatherings, Cloudflare hosts web content, and Supabase stores account and app data. With your permission, AI requests are handled by Alibaba Cloud as described below.",
    ],
    [
      "Community discussions",
      "Anyone with a shared link can read approved discussion posts and comments after review without signing in. The public page omits profile names. Messaging and social apps may display and retain the discussion title and an excerpt in link previews. Eligible discussion posts, comments and seven-day group messages may be visible to other members while safety screening runs. Content held by screening is hidden and can be reviewed by moderators. Prayer requests and testimonies still go through review before sharing. If you agree to community AI, your posts, prayer requests and messages, including earlier ones, may be sent through Supabase to our external AI provider, Alibaba Cloud, for safety screening and translation. Translations are requested only when both the author and the viewer have agreed. Without permission, content remains in its original language. Some community writing requires consent, and content that can still be submitted may need human review. You can change your choice in Preferences. AI can make mistakes; uncertain cases go to moderators.",
    ],
    [
      "Confessions shared with listeners",
      "Sharing a confession uploads only the text and optional audio you explicitly submit. Submissions and responses are reviewed before sharing. If you enable Community AI and separately agree for a submission, its text and optional recording may be sent through Supabase to Alibaba Cloud for automated safety checks, including a later recheck. Recordings are transcribed for screening; the app does not save the transcript. Without both permissions, or when the result is uncertain, a moderator reviews it. Listeners see themes and requested support; one listener at a time can open a confession for six hours. Without a response, it returns to the list. Only one comfort response is permitted and is visible to the writer, listener and authorized moderators. Names and emails are hidden from listeners, but moderators can access account-linked submissions and reports. The author may send a separate friend request after receiving approved comfort. The request shares the author's profile name, while the listener's profile stays private until they accept. The request contains no confession or comfort content. A voice or the details you write may identify you. This is not end-to-end encryption or sacramental confession. Reports hide content pending review. You can close replies, block a person, or delete your confession and response. Moderation records are stored separately; contact support for deletion requests. No real-time monitoring or immediate reply is promised.",
    ],
    [
      "Your private journal",
      "Your submitted journal entries, reflections, conversations and recordings are saved to your account in Supabase and can be accessed on your signed-in devices. Access is restricted to your account, but the service can process the data: it is not end-to-end encrypted. A device copy is encrypted locally. Older on-device entries are added only when you choose. Deleting your account deletes its synced journal; separate device copies must be removed on that device. PDF exports are readable, while encrypted backups require their recovery key. AI guidance is optional and requires your agreement. If enabled, the journal text, Bible study questions, recent conversation and language and tradition preferences are sent through Supabase to our external AI provider, Alibaba Cloud, to produce a response. A recording is sent only when you request transcription. Processing may occur outside your country. You can withdraw permission in Preferences.",
    ],
    [
      "Your account and community",
      "Supabase processes your sign-in email and account identifiers. Your profile and community activity are stored separately from your journal. Account deletion removes the synced journal, profile and linked community records. Separately stored device copies must be deleted on the device. Operational backups may remain for the provider’s configured retention period.",
    ],
    [
      "Your choices",
      "Microphone access is requested when you record. Local reminders and gathering push notifications require permission. Optional email updates require consent and a verified address. No precise location or contact list is requested. External publishers and charities apply their own privacy policies. Audio gatherings, when configured, use LiveKit; other participants can hear anything you choose to say.",
    ],
    [
      "Care and moderation",
      "Grace & Gather is a spiritual wellbeing app, not therapy or emergency care. Journal entries are not monitored. Community harassment, hate, spam, unsafe medical advice and disclosure of another person’s private information are prohibited. Use Report or Block, or contact support. Resources and book suggestions do not promise recovery.",
    ],
    [
      "Questions and rights",
      "Contact Grace & Gather at hello@graceandgather.online to request help, access, correction or deletion of account data. You can export an encrypted local journal, delete entries and remove all device data in Account.",
    ],
    [
      "Usage analytics",
      "We use PostHog on EU servers to understand app usage, including app opens, onboarding, feature use and purchase attempts. Events can include language, Christian tradition and an account identifier; they do not include your journal text, messages, recordings, name or email. Because the identifier is linked to your account, these events are pseudonymous, not fully anonymous. We do not record your screen or use this data for advertising. You can turn off usage analytics in Profile.",
    ],
    [
      "Optional newsletter",
      "If you sign up on our website and confirm by email, Grace & Gather may email you reflections, news and offers. You can unsubscribe in any newsletter. Accepting these terms alone does not subscribe you. We store your email, language and consent dates in Supabase and use Resend for delivery. Confirmation links expire after 24 hours. Unsubscribing removes your entry from our newsletter list. The list is separate from your app account.",
    ],
  ],
  pt: [
    [
      "Medição de anúncios do Google no iPhone",
      "A partir da versão 1.0.6, se você permitir o rastreamento e compartilhar dados de uso, o Google Analytics para Firebase usará um identificador da instalação, informações do dispositivo e da rede, atividade no app, primeiras aberturas, cadastros, testes e assinaturas pagas com valor e moeda para medir os anúncios do Google. A personalização de anúncios fica desativada. Não enviamos ao Google seu e-mail, orações, diário, mensagens ou preferências religiosas. Desative no Perfil, em compartilhamento de dados de uso, ou nos ajustes de rastreamento do iPhone.",
    ],
    [
      "Medição opcional de anúncios no iPhone",
      "A partir da versão 1.0.6, se você permitir o rastreamento, o TikTok recebe identificadores do dispositivo e eventos do app (instalações, aberturas, cadastros, testes e assinaturas pagas com valor e moeda) para medir anúncios. Desde a versão 1.0.5, se você permitir o rastreamento, o SDK da Meta compartilha com a Meta identificadores do dispositivo e de publicidade, dados de rede e eventos de ativação, cadastro, teste e assinatura paga, incluindo valor e moeda. A Meta pode combinar atividades entre apps e sites para medir e otimizar anúncios. Não enviamos à Meta seu identificador de conta, email, preferências religiosas, orações, diário ou mensagens. Você pode recusar ou mudar a permissão nos Ajustes do iPhone em Privacidade e Segurança, Rastreamento. O app funciona de qualquer forma.",
    ],
    [
      "Assinatura e cópias temporárias de respostas",
      "Nas assinaturas da App Store, a Apple processa o pagamento e o RevenueCat ajuda a verificar o acesso com o identificador da sua conta, registros de compra, status e validade da assinatura. Não recebemos os dados completos do cartão nem enviamos seu diário ao RevenueCat. Para que uma nova tentativa da mesma resposta não desconte o limite duas vezes, o Supabase guarda temporariamente a resposta gerada e um identificador protegido por hash junto aos registros de uso. As cópias de respostas do diário vencem na próxima renovação diária do limite, à meia-noite no seu fuso horário; as de estudo vencem na próxima renovação mensal, à meia-noite do primeiro dia do mês no seu fuso horário. A limpeza automática roda a cada hora e normalmente remove as cópias vencidas em até um dia após essa renovação; falhas do serviço podem atrasá-la. Entradas do diário e notas salvas ficam separadas e não são excluídas nessa limpeza. Excluir a conta remove suas cópias temporárias e registros de uso. A retenção pelo provedor de IA está descrita acima.",
    ],
    [
      "Retenção e exclusão",
      "As entradas e conversas do diário permanecem na sua conta até você excluí-las. Os itens excluídos podem ser recuperados por 30 dias; a limpeza acontece quando o aplicativo está aberto, portanto a remoção pode demorar mais. Se você ativar a limpeza automática de conversas, o prazo e o aviso prévio aparecem no aplicativo. Cópias separadas no aparelho e arquivos exportados permanecem até você removê-los. Ao usar um recurso de IA, o provedor de IA normalmente retém solicitações e respostas por até 30 dias; exigências legais ou de segurança podem exigir retenção maior. Excluir conteúdo no aplicativo não remove imediatamente solicitações já enviadas ao provedor de IA. Cópias de segurança, caso sejam criadas, seguem seus próprios prazos de retenção.",
    ],
    [
      "Serviços que usamos",
      "Grace & Gather é operado por Jessica Nascimento, pessoa física. Conforme os recursos utilizados, a Apple oferece acesso à conta e notificações, a Expo ajuda a enviar notificações, a Resend pode enviar emails, a LiveKit oferece encontros de áudio, a Cloudflare hospeda conteúdo web e o Supabase armazena dados da conta e do aplicativo. Com sua permissão, solicitações de IA são processadas pela Alibaba Cloud, conforme explicado abaixo.",
    ],
    [
      "Discussões da comunidade",
      "Após a revisão, qualquer pessoa com o link pode ler as discussões e os comentários aprovados sem entrar na conta. A página pública não exibe nomes de perfil. Publicações e comentários em discussões e mensagens de grupos de sete dias que se qualificam podem ficar visíveis enquanto passam pela análise de segurança. O conteúdo retido fica oculto e pode ser revisado pela moderação. Pedidos de oração e testemunhos passam por revisão antes de serem compartilhados. Se você permitir a IA da comunidade, suas publicações, pedidos de oração e mensagens, inclusive os anteriores, podem ser enviados pelo Supabase ao nosso provedor externo de IA, Alibaba Cloud, para análise de segurança e tradução. As traduções são solicitadas apenas quando autor e leitor concordam. Sem permissão, o conteúdo fica no idioma original. Algumas ações na comunidade exigem consentimento. O conteúdo que ainda puder ser enviado pode precisar de revisão humana. Você pode mudar sua escolha em Preferências. A IA pode errar; casos incertos vão aos moderadores.",
    ],
    [
      "Confissões compartilhadas",
      "Compartilhar envia apenas o texto e áudio que você confirmar. Envios e respostas passam por revisão antes de serem compartilhados. Se você ativar a IA da comunidade e concordar separadamente para um envio, o texto e a gravação opcional poderão ser enviados pelo Supabase à Alibaba Cloud para análises automáticas de segurança, inclusive uma nova verificação depois. Gravações são transcritas para análise; o aplicativo não salva a transcrição. Sem as duas permissões, ou em caso de dúvida, um moderador fará a revisão. Ouvintes veem temas e apoio solicitado; uma pessoa por vez pode abrir uma confissão por seis horas. Sem resposta, ela volta à lista. Uma única resposta fica visível para autor, ouvinte e moderadores autorizados. Nome e email ficam ocultos dos ouvintes; moderadores acessam envios e denúncias vinculados à conta. Depois de receber uma resposta aprovada, quem compartilhou pode enviar um pedido de amizade separado. O pedido mostra o nome de perfil do autor e mantém o perfil do ouvinte privado até a aceitação. O pedido não inclui o conteúdo da partilha ou da resposta. Voz e detalhes podem identificar você. Não é criptografia de ponta a ponta nem confissão sacramental. Denúncias ocultam conteúdo para revisão. Você pode encerrar respostas, bloquear e excluir a confissão e resposta. Registros de moderação ficam separados; contate o suporte para exclusão. Não há monitoramento em tempo real nem promessa de resposta imediata.",
    ],
    [
      "Seu diário privado",
      "Suas entradas, reflexões, conversas e gravações enviadas são salvas na sua conta no Supabase e podem ser acessadas nos seus aparelhos conectados. O acesso é restrito à sua conta, mas o serviço pode processar os dados: não há criptografia de ponta a ponta. Uma cópia é criptografada no aparelho. Entradas antigas deste aparelho só são adicionadas se você escolher. Excluir a conta exclui o diário sincronizado; cópias separadas devem ser apagadas no aparelho. PDFs são legíveis; cópias criptografadas exigem a chave de recuperação. A orientação por IA é opcional e requer sua concordância. Quando ativada, o texto do diário, perguntas sobre a Bíblia, a conversa recente e as preferências de idioma e tradição são enviados pelo Supabase ao nosso provedor externo de IA, Alibaba Cloud, para gerar uma resposta. Um áudio só é enviado quando você pede a transcrição. O processamento pode ocorrer fora do seu país. Você pode retirar sua permissão em Preferências.",
    ],
    [
      "Sua conta e comunidade",
      "O Supabase processa seu email e identificadores de acesso. Seu perfil e suas atividades na comunidade ficam separados do diário. A exclusão da conta remove o diário sincronizado, o perfil e os registros vinculados da comunidade. Cópias separadas precisam ser apagadas no aparelho. Cópias operacionais podem permanecer pelo prazo configurado no provedor.",
    ],
    [
      "Suas escolhas",
      "Pedimos acesso ao microfone ao gravar. Lembretes e notificações exigem permissão. Atualizações opcionais por email exigem consentimento e endereço verificado. Não solicitamos localização precisa ou contatos. Sites externos têm suas próprias políticas. Encontros de áudio, quando configurados, usam LiveKit; outros participantes ouvem o que você decidir compartilhar.",
    ],
    [
      "Estatísticas de uso",
      "Usamos o PostHog, com servidores na União Europeia, para entender o uso do aplicativo, como aberturas, cadastro, uso dos recursos e tentativas de compra. Os eventos podem incluir idioma, tradição cristã e um identificador da conta; não incluem textos do diário, mensagens, gravações, nome ou email. Como o identificador está vinculado à conta, esses dados são pseudonimizados, não totalmente anônimos. Não gravamos sua tela nem usamos esses dados para publicidade. Você pode desativar os dados de uso no Perfil.",
    ],
    [
      "Cuidado e moderação",
      "Grace & Gather é um app de bem-estar espiritual, não terapia ou atendimento de emergência. O diário não é monitorado. Assédio, ódio, spam, orientações médicas perigosas e divulgação de informações privadas de terceiros são proibidos. Use Denunciar ou Bloquear, ou contate o suporte. Os recursos e livros não prometem recuperação.",
    ],
    [
      "Dúvidas e direitos",
      "Contate Grace & Gather em hello@graceandgather.online para solicitar ajuda, acesso, correção ou exclusão de dados. Em Conta, você pode exportar uma cópia criptografada ou excluir dados locais.",
    ],

    [
      "Boletim opcional",
      "Se você se inscrever no site e confirmar por e-mail, o Grace & Gather poderá enviar reflexões, novidades e ofertas. Você pode cancelar em qualquer boletim. Aceitar estes termos não faz sua inscrição. Guardamos seu e-mail, idioma e datas de consentimento no Supabase e usamos o Resend para o envio. O link de confirmação expira em 24 horas. Ao cancelar, removemos seu cadastro da lista, que é separada da sua conta no aplicativo.",
    ],
  ],
  es: [
    [
      "Medición de anuncios de Google en iPhone",
      "Desde la versión 1.0.6, si permites el rastreo y compartes datos de uso, Google Analytics para Firebase usa un identificador de instalación, datos del dispositivo y la red, actividad en la app, primeras aperturas, registros, pruebas y suscripciones de pago con importe y moneda para medir los anuncios de Google. La personalización está desactivada. No enviamos a Google tu correo, oraciones, diario, mensajes ni preferencias religiosas. Puedes desactivarlo en Perfil, en datos de uso, o en los ajustes de rastreo del iPhone.",
    ],
    [
      "Medición opcional de anuncios en el iPhone",
      "Desde la versión 1.0.6, si permites el rastreo, TikTok recibe identificadores del dispositivo y eventos de la app (instalaciones, aperturas, registros, pruebas y suscripciones de pago con importe y moneda) para medir anuncios. Desde la versión 1.0.5, si permites el rastreo, el SDK de Meta comparte con Meta identificadores del dispositivo y de publicidad, información de red y eventos de activación, registro, prueba y suscripción de pago, incluidos importe y moneda. Meta puede relacionar actividades entre apps y sitios para medir y optimizar anuncios. No enviamos a Meta tu identificador de cuenta, correo, preferencias religiosas, oraciones, diario ni mensajes. Puedes rechazar o cambiar el permiso en Ajustes del iPhone, Privacidad y seguridad, Rastreo. La app funciona igualmente.",
    ],
    [
      "Suscripción y copias temporales de respuestas",
      "En las suscripciones de App Store, Apple procesa el pago y RevenueCat ayuda a verificar el acceso con el identificador de tu cuenta, los registros de compra, el estado y el vencimiento de la suscripción. No recibimos los datos completos de tu tarjeta ni enviamos tu diario a RevenueCat. Para no descontar dos veces del límite al reintentar una respuesta, Supabase guarda temporalmente la respuesta generada y un identificador de solicitud mediante hash junto a los registros de uso. Las copias del diario vencen en el siguiente reinicio diario, a medianoche en tu zona horaria; las de estudio, al inicio del siguiente mes natural, a medianoche del día primero en tu zona horaria. La limpieza se ejecuta cada hora y normalmente elimina las copias vencidas en el plazo de un día tras ese reinicio; una interrupción puede retrasarla. Las entradas y notas guardadas son independientes y no se eliminan con esta limpieza. Eliminar la cuenta borra sus copias temporales y registros de uso. La retención del proveedor de IA se describe arriba.",
    ],
    [
      "Conservación y eliminación",
      "Las entradas y conversaciones del diario permanecen en tu cuenta hasta que las elimines. Los elementos eliminados se pueden recuperar durante 30 días; la limpieza se realiza con la aplicación abierta, por lo que la eliminación puede tardar más. Si activas la limpieza automática de conversaciones, el plazo y el aviso previo se muestran en la aplicación. Las copias separadas del dispositivo y los archivos exportados permanecen hasta que los elimines. Si utilizas una función de IA, el proveedor normalmente conserva las solicitudes y respuestas hasta 30 días; los requisitos legales o de seguridad pueden exigir una conservación mayor. Eliminar contenido de la aplicación no borra inmediatamente las solicitudes ya enviadas al proveedor de IA. Las copias de seguridad, si se crean, siguen sus propios plazos de conservación.",
    ],
    [
      "Servicios que utilizamos",
      "Grace & Gather está gestionado por Jessica Nascimento, persona física. Según las funciones que uses, Apple ofrece inicio de sesión y notificaciones, Expo ayuda a entregar notificaciones, Resend puede enviar correos, LiveKit ofrece reuniones de audio, Cloudflare aloja contenido web y Supabase almacena datos de la cuenta y la aplicación. Con tu permiso, Alibaba Cloud procesa las solicitudes de IA como se explica a continuación.",
    ],
    [
      "Conversaciones de la comunidad",
      "Tras la revisión, cualquiera con el enlace puede leer los debates y comentarios aprobados sin iniciar sesión. La página pública omite los nombres de perfil. Las publicaciones y comentarios de los debates y los mensajes de los grupos de siete días que cumplan las condiciones pueden ser visibles mientras se realiza la revisión de seguridad. El contenido retenido se oculta y puede ser revisado por moderadores. Las peticiones de oración y los testimonios se revisan antes de compartirse. Si aceptas la IA de la comunidad, tus publicaciones, peticiones de oración y mensajes, incluidos los anteriores, pueden enviarse mediante Supabase a nuestro proveedor externo de IA, Alibaba Cloud, para revisión de seguridad y traducción. Las traducciones solo se solicitan si autor y lector han dado su permiso. Sin permiso, el contenido permanece en su idioma original. Algunas acciones de la comunidad requieren consentimiento. El contenido que aún se pueda enviar puede requerir revisión humana. Puedes cambiar tu elección en Preferencias. La IA puede equivocarse; los casos dudosos pasan a moderadores.",
    ],
    [
      "Confesiones compartidas",
      "Compartir envía solo el texto y audio que confirmes. Los envíos y respuestas se revisan antes de compartirse. Si activas la IA de la comunidad y aceptas por separado para un envío, su texto y grabación opcional pueden enviarse mediante Supabase a Alibaba Cloud para revisiones automáticas de seguridad, incluida una posterior. Las grabaciones se transcriben para la revisión; la aplicación no guarda la transcripción. Sin ambos permisos, o ante dudas, un moderador las revisará. Los oyentes ven temas y apoyo solicitado; una persona a la vez puede abrir una confesión por seis horas. Sin respuesta, vuelve a la lista. Una única respuesta es visible para autor, oyente y moderadores. Nombre y correo se ocultan a oyentes; los moderadores acceden a envíos y reportes vinculados a la cuenta. Quien compartió puede enviar una solicitud de amistad separada tras recibir una respuesta aprobada. La solicitud muestra el nombre de perfil de quien la envía. El perfil del oyente sigue siendo privado hasta que acepte. La solicitud no incluye el contenido de la confesión ni de la respuesta. Voz y detalles pueden identificarte. No es cifrado de extremo a extremo ni confesión sacramental. Los reportes ocultan contenido para revisión. Puedes cerrar respuestas, bloquear o eliminar confesión y respuesta. Los registros de moderación se guardan aparte; contacta al soporte para borrarlos. No hay supervisión en tiempo real ni promesa de respuesta inmediata.",
    ],
    [
      "Tu diario privado",
      "Tus entradas enviadas, reflexiones, conversaciones y grabaciones se guardan en tu cuenta de Supabase y se sincronizan con tus dispositivos conectados. El acceso está limitado a tu cuenta, pero el servicio puede procesar los datos: no hay cifrado de extremo a extremo. Una copia se cifra en el dispositivo. Las entradas anteriores solo se añaden si lo eliges. Al eliminar la cuenta se elimina el diario sincronizado; las copias separadas se borran en el dispositivo. Los PDF son legibles; las copias cifradas requieren su clave. La orientación con IA es opcional y requiere tu consentimiento. Al activarla, el texto del diario, las preguntas bíblicas, la conversación reciente y tus preferencias de idioma y tradición se envían mediante Supabase a nuestro proveedor externo de IA, Alibaba Cloud. El audio solo se envía si solicitas transcripción. El procesamiento puede ocurrir fuera de tu país. Puedes retirar tu permiso en Preferencias.",
    ],
    [
      "Tu cuenta y comunidad",
      "Supabase procesa tu correo e identificadores de acceso. Tu perfil y actividad comunitaria se guardan separados del diario. Eliminar la cuenta elimina el diario sincronizado, el perfil y los registros comunitarios vinculados. Las copias separadas deben borrarse en el dispositivo. Las copias operativas pueden permanecer durante el plazo configurado por el proveedor.",
    ],
    [
      "Tus decisiones",
      "Pedimos permiso de micrófono al grabar. Recordatorios y notificaciones requieren permiso. Las novedades opcionales por correo requieren consentimiento y una dirección verificada. No pedimos ubicación precisa ni contactos. Los sitios externos tienen sus propias políticas. Las reuniones de audio usan LiveKit cuando está configurado; los participantes oyen lo que decidas compartir.",
    ],
    [
      "Estadísticas de uso",
      "Usamos PostHog, con servidores en la Unión Europea, para entender el uso de la aplicación, como aperturas, registro, uso de funciones e intentos de compra. Los eventos pueden incluir idioma, tradición cristiana y un identificador de cuenta; no incluyen textos del diario, mensajes, grabaciones, nombre ni correo electrónico. Como el identificador está vinculado a la cuenta, estos datos son seudonimizados, no totalmente anónimos. No grabamos la pantalla ni usamos estos datos para publicidad. Puedes desactivar los datos de uso en Perfil.",
    ],
    [
      "Cuidado y moderación",
      "Grace & Gather es una app de bienestar espiritual, no terapia ni atención de emergencia. No se supervisa el diario. Se prohíben acoso, odio, spam, consejos médicos peligrosos y datos privados ajenos. Usa Denunciar o Bloquear, o contacta con ayuda. Los recursos y libros no prometen recuperación.",
    ],
    [
      "Preguntas y derechos",
      "Contacta con Grace & Gather en hello@graceandgather.online para pedir ayuda, acceso, corrección o eliminación de datos. En Cuenta puedes exportar una copia cifrada o borrar datos locales.",
    ],

    [
      "Boletín opcional",
      "Si te suscribes en el sitio web y confirmas por correo, Grace & Gather podrá enviarte reflexiones, noticias y ofertas. Puedes darte de baja en cualquier boletín. Aceptar estos términos no te suscribe. Guardamos tu correo, idioma y fechas de consentimiento en Supabase y usamos Resend para los envíos. El enlace de confirmación caduca en 24 horas. Al cancelar, eliminamos tu registro de la lista, que es independiente de tu cuenta en la aplicación.",
    ],
  ],
  ru: [
    [
      "Измерение рекламы Google на iPhone",
      "С версии 1.0.6 при разрешении отслеживания и передачи данных об использовании Google Analytics для Firebase использует идентификатор установки, данные устройства и сети, сведения об активности, первых запусках, регистрациях, пробных периодах и платных подписках с суммой и валютой для оценки рекламы Google. Персонализация рекламы отключена. Мы не передаём Google вашу почту, молитвы, дневник, сообщения или религиозные предпочтения. Отключить передачу можно в профиле или в настройках отслеживания iPhone.",
    ],
    [
      "Необязательная оценка рекламы на iPhone",
      "С версии 1.0.6 при разрешённом отслеживании TikTok получает идентификаторы устройства и события приложения (установки, открытия, регистрации, пробные периоды и платные подписки с суммой и валютой) для оценки рекламы. Начиная с версии 1.0.5, если вы разрешите отслеживание, SDK Meta передаст Meta идентификаторы устройства и рекламы, сетевые сведения и события активации, регистрации, пробного периода и платной подписки с суммой и валютой. Meta может сопоставлять действия в приложениях и на сайтах для оценки и оптимизации рекламы. Мы не передаем Meta идентификатор аккаунта, почту, религиозные предпочтения, молитвы, дневник или сообщения. Можно отказаться или изменить разрешение в настройках iPhone в разделе «Конфиденциальность и безопасность», «Отслеживание». Приложение работает и без разрешения.",
    ],
    [
      "Подписка и временные копии ответов",
      "При подписке через App Store платёж обрабатывает Apple. RevenueCat помогает проверять доступ по идентификатору аккаунта, сведениям о покупке, статусу и сроку подписки. Мы не получаем полные данные карты и не передаём дневник в RevenueCat. Чтобы повторная попытка получить тот же ответ не списывала лимит дважды, Supabase временно хранит созданный ответ, хеш идентификатора запроса и записи об использовании. Копии ответов дневника истекают при следующем ежедневном сбросе в полночь по вашему часовому поясу, а ответы для изучения Библии — в полночь первого числа следующего календарного месяца по вашему часовому поясу. Автоматическая очистка выполняется каждый час и обычно удаляет истёкшие копии в течение суток после этого сброса; сбой может задержать удаление. Сохранённые записи дневника и заметки хранятся отдельно и при этой очистке не удаляются. Удаление аккаунта удаляет его временные копии и записи об использовании. Срок хранения у провайдера ИИ описан выше.",
    ],
    [
      "Хранение и удаление",
      "Записи дневника и разговоры хранятся в вашем аккаунте, пока вы их не удалите. Удалённые материалы можно восстановить в течение 30 дней; очистка выполняется, когда приложение открыто, поэтому удаление может занять больше времени. Если включена автоматическая очистка разговоров, её сроки и предварительное уведомление показываются в приложении. Отдельные копии на устройстве и экспортированные файлы сохраняются, пока вы их не удалите. Когда вы пользуетесь функцией с ИИ, провайдер ИИ обычно хранит запросы и ответы до 30 дней; по требованиям закона или безопасности этот срок может быть дольше. Удаление материалов в приложении не означает, что запросы, уже отправленные провайдеру ИИ, удаляются сразу. У резервных копий, если они создаются, свои сроки хранения.",
    ],
    [
      "Сервисы, которыми мы пользуемся",
      "Приложением Grace & Gather управляет Jessica Nascimento, физическое лицо. В зависимости от того, какими функциями вы пользуетесь, Apple обеспечивает вход и уведомления, Expo помогает доставлять уведомления, Resend может отправлять письма, LiveKit обеспечивает работу аудиовстреч, Cloudflare размещает веб-контент, а Supabase хранит данные аккаунта и приложения. С вашего разрешения запросы к ИИ обрабатывает Alibaba Cloud, как описано ниже.",
    ],
    [
      "Обсуждения в сообществе",
      "После проверки одобренные обсуждения и комментарии доступны по ссылке без входа в аккаунт. Имена из профилей на открытой странице не отображаются. Подходящие публикации и комментарии в обсуждениях, а также сообщения в семидневных группах могут быть видны участникам во время проверки безопасности. Материалы, задержанные при проверке, скрываются и могут быть проверены модераторами. Просьбы о молитве и свидетельства проверяются перед публикацией. Если вы разрешите помощь ИИ в сообществе, ваши публикации, просьбы о молитве и сообщения, в том числе прежние, могут отправляться через Supabase внешнему провайдеру ИИ Alibaba Cloud для проверки безопасности и перевода. Перевод запрашивается только с согласия автора и читателя. Без разрешения материалы остаются на языке оригинала. Для некоторых действий в сообществе требуется согласие. Материалы, которые всё же можно отправить, могут быть переданы модераторам. Вы можете изменить выбор в настройках. ИИ может ошибаться; сомнительные случаи рассматривают модераторы.",
    ],
    [
      "Исповеди и слушатели",
      "Когда вы делитесь исповедью, загружаются только текст и аудиозапись (если вы её добавили), которые вы сами подтвердили. Исповеди и ответы проверяются перед показом. Если включена помощь ИИ в сообществе и вы дали отдельное согласие для конкретного сообщения, его текст и аудиозапись (если она есть) могут отправляться через Supabase в Alibaba Cloud для автоматической проверки безопасности, в том числе повторной. Аудиозаписи расшифровываются для проверки; приложение не сохраняет расшифровку. Если нет обоих разрешений или результат вызывает сомнения, сообщение проверит модератор. Слушатели видят тему и то, какой поддержки вы просите; открыть исповедь может только один слушатель за раз, на шесть часов. Если ответа нет, исповедь возвращается в список. Возможен только один ответ; его видят автор, слушатель и модераторы. Имя и почта скрыты от слушателей, но модераторы видят материалы и жалобы, связанные с аккаунтом. Получив одобренный ответ, автор может отправить отдельный запрос в друзья. В запросе видно имя профиля автора. Профиль слушателя остаётся скрыт, пока он не примет запрос. Содержание исповеди и ответа в запрос не включается. Вас могут узнать по голосу или по подробностям, которые вы напишете. Это не сквозное шифрование и не церковное таинство исповеди. После жалобы материалы скрываются до проверки. Можно закрыть ответы, заблокировать человека или удалить исповедь и ответ. Записи о модерации хранятся отдельно; чтобы запросить их удаление, обратитесь в поддержку. В реальном времени за сообщениями никто не следит, и немедленного ответа мы не обещаем.",
    ],
    [
      "Личный дневник",
      "Отправленные записи, размышления, разговоры и аудио сохраняются в вашем аккаунте в сервисе Supabase и доступны на ваших устройствах. Доступ к ним есть только из вашего аккаунта, но сервис может обрабатывать данные: сквозное шифрование не используется. Копия на устройстве зашифрована. Старые записи с устройства добавляются, только если вы сами это выберете. При удалении аккаунта синхронизированный дневник удаляется; отдельные копии нужно удалить на самом устройстве. PDF-файлы не зашифрованы, а для зашифрованной резервной копии нужен ключ. Подсказки ИИ необязательны и требуют вашего согласия. Если они включены, текст дневника, вопросы о Библии, недавний разговор и настройки языка и традиции отправляются через Supabase внешнему провайдеру ИИ Alibaba Cloud. Аудио отправляется, только когда вы просите его расшифровать. Обработка может происходить за пределами вашей страны. Согласие можно отозвать в настройках.",
    ],
    [
      "Аккаунт и сообщество",
      "Supabase обрабатывает адрес электронной почты, с которым вы входите, и идентификаторы аккаунта. Профиль и действия в сообществе хранятся отдельно от дневника. При удалении аккаунта удаляются синхронизированный дневник, профиль и связанные с аккаунтом записи в сообществе. Отдельные копии нужно удалить на самом устройстве. Служебные резервные копии могут храниться в течение срока, установленного провайдером.",
    ],
    [
      "Ваш выбор",
      "Доступ к микрофону запрашивается, когда вы начинаете запись. Для напоминаний и уведомлений нужно ваше разрешение. Письма с новостями необязательны: для них нужны ваше согласие и подтверждённый адрес. Точная геолокация и список контактов не запрашиваются. У внешних сайтов свои политики конфиденциальности. Аудиовстречи, если они подключены, проходят через LiveKit; другие участники слышат всё, что вы решите сказать.",
    ],
    [
      "Статистика использования",
      "Мы используем PostHog на серверах в ЕС, чтобы понимать, как используется приложение: открытия, регистрация, использование функций и попытки покупок. События могут включать язык, христианскую традицию и идентификатор аккаунта, но не содержат текст дневника, сообщения, записи, имя или email. Идентификатор связан с аккаунтом, поэтому данные псевдонимизированы, а не полностью анонимны. Мы не записываем экран и не используем эти данные для рекламы. Сбор данных об использовании можно отключить в профиле.",
    ],
    [
      "Забота и модерация",
      "Grace & Gather — приложение для духовного благополучия, а не психотерапия и не экстренная помощь. Записи в дневнике никто не отслеживает. Запрещены травля, проявления ненависти, спам, опасные медицинские советы и разглашение чужих личных данных. Воспользуйтесь функциями «Пожаловаться» и «Заблокировать» или обратитесь в поддержку. Материалы и книги не обещают выздоровления.",
    ],
    [
      "Вопросы и ваши права",
      "Чтобы получить помощь или доступ к данным, исправить или удалить их, напишите в Grace & Gather по адресу hello@graceandgather.online. В разделе «Аккаунт» можно экспортировать зашифрованную копию или удалить данные с устройства.",
    ],

    [
      "Рассылка по желанию",
      "Если вы подпишетесь на сайте и подтвердите адрес, Grace & Gather сможет присылать размышления, новости и предложения. Отписаться можно в любом письме. Принятие условий не оформляет подписку. Мы храним адрес, язык и даты согласия в Supabase и отправляем письма через Resend. Ссылка для подтверждения действует 24 часа. При отписке мы удаляем запись из списка рассылки, который ведётся отдельно от учётной записи приложения.",
    ],
  ],
};
export default function Privacy() {
  const { profile } = useApp();
  return (
    <Screen back>
      <Heading>{label(profile.language, "privacy")}</Heading>
      <Body small>Grace & Gather · 30 December 2026</Body>
      <Card>
        <Subheading>{journalCopy(profile.language, "journal")}</Subheading>
        <Body>{journalCopy(profile.language, "archivedInfo")}</Body>
        <Body>{journalCopy(profile.language, "cleanupInfo")}</Body>
        <Body>{journalCopy(profile.language, "trashInfo")}</Body>
        <Body>{journalCopy(profile.language, "pdfInfo")}</Body>
        <Body>{journalCopy(profile.language, "backupInfo")}</Body>
      </Card>
      {policy[profile.language].map(([title, body]) => (
        <Card key={title}>
          <Subheading>{title}</Subheading>
          <Body>{body}</Body>
        </Card>
      ))}
      <Body>{copy(profile.language, "supportBoundary")}</Body>
      <External
        title="hello@graceandgather.online"
        url="mailto:hello@graceandgather.online"
      />
    </Screen>
  );
}
