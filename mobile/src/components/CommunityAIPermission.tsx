import { useEffect, useRef, useState } from "react";
import { backend } from "../lib/backend";
import type { Language } from "../lib/content";
import { WRITE_WORDS, forgetWriteChoice } from "../lib/community-write";
import { Disclosure, TextAction } from "./CommunityControls";
import { Body, Button, Card, Notice, Subheading } from "./quiet-ui";

const words = {
  en: {
    title: "Community AI",
    info: "AI can help translate conversations and review submissions more quickly. With your permission, your posts, prayer requests and messages, including earlier ones, may be sent through Supabase to our AI provider, Alibaba Cloud, for translation and safety checks. Without it, content stays in its original language and posts go to human review. You can change this in Preferences.",
    agree: "I agree",
    revoke: "Turn off community AI",
    enabled: "Community AI permitted",
    failed: "Couldn’t save your choice. Try again.",
  },
  pt: {
    title: "IA da comunidade",
    info: "A IA pode ajudar a traduzir conversas e revisar envios mais rapidamente. Com sua permissão, suas publicações, pedidos de oração e mensagens, inclusive os anteriores, podem ser enviados pelo Supabase ao nosso provedor de IA, Alibaba Cloud, para tradução e análise de segurança. Sem permissão, o conteúdo fica no idioma original e as publicações vão para revisão humana. Você pode mudar em Preferências.",
    agree: "Concordo",
    revoke: "Desativar IA da comunidade",
    enabled: "IA da comunidade permitida",
    failed: "Não foi possível salvar sua escolha. Tente novamente.",
  },
  es: {
    title: "IA de la comunidad",
    info: "La IA puede ayudar a traducir conversaciones y revisar envíos más rápido. Con tu permiso, tus publicaciones, peticiones de oración y mensajes, incluidos los anteriores, pueden enviarse mediante Supabase a nuestro proveedor de IA, Alibaba Cloud, para traducción y revisión de seguridad. Sin permiso, el contenido queda en su idioma original y las publicaciones pasan a revisión humana. Puedes cambiarlo en Preferencias.",
    agree: "Acepto",
    revoke: "Desactivar IA de la comunidad",
    enabled: "IA de la comunidad permitida",
    failed: "No se pudo guardar tu elección. Inténtalo de nuevo.",
  },
  ru: {
    title: "Помощь ИИ в сообществе",
    info: "ИИ переводит разговоры на ваш язык и помогает быстрее проверять сообщения. Если вы разрешите, ваши публикации, просьбы о молитве и сообщения, в том числе прежние, смогут передаваться через Supabase нашему провайдеру ИИ Alibaba Cloud для перевода и проверки. Без разрешения тексты останутся на языке автора, а публикации будут проверять модераторы. Изменить решение можно в настройках.",
    agree: "Разрешить",
    revoke: "Отключить помощь ИИ",
    enabled: "Сейчас включена",
    failed: "Не удалось сохранить выбор. Попробуйте ещё раз.",
  },
};

export function useCommunityAIPreference(language: Language) {
  const t = words[language],
    [allowed, setAllowed] = useState(false),
    [busy, setBusy] = useState(!!backend),
    [error, setError] = useState(""),
    [loaded, setLoaded] = useState(!backend),
    [retry, setRetry] = useState(0);
  const owner = useRef<string | null>(null);
  useEffect(() => {
    let active = true,
      received = false,
      sequence = 0;
    if (!backend) return;
    const client = backend;
    function load(userId: string | null) {
      if (sequence > 0 && owner.current === userId) return;
      owner.current = userId;
      const request = ++sequence;
      setAllowed(false);
      setError("");
      setBusy(!!userId);
      setLoaded(!userId);
      if (!userId) return;
      // Never await another Supabase call inside an auth callback.
      setTimeout(
        () =>
          void Promise.resolve(client.rpc("ai_community_permission"))
            .then((result) => {
              if (active && request === sequence) {
                setAllowed(result.data === true && !result.error);
                setBusy(false);
                setLoaded(!result.error);
                if (result.error) setError("load_failed");
              }
            })
            .catch(() => {
              if (active && request === sequence) {
                setBusy(false);
                setError("load_failed");
              }
            }),
        0,
      );
    }
    void client.auth.getSession().then(({ data }) => {
      if (active && !received) load(data.session?.user.id ?? null);
    });
    const subscription = client.auth.onAuthStateChange((_event, session) => {
      received = true;
      load(session?.user.id ?? null);
    });
    return () => {
      active = false;
      sequence++;
      owner.current = null;
      subscription.data.subscription.unsubscribe();
    };
  }, [retry]);
  async function save(next: boolean) {
    const expectedOwner = owner.current;
    if (!backend || busy || !expectedOwner || !loaded) throw Error(t.failed);
    setBusy(true);
    setError("");
    try {
      const result = await backend.rpc("set_ai_community_permission", {
        p_allowed: next,
        p_expected_user: expectedOwner,
      });
      if (owner.current !== expectedOwner) throw Error(t.failed);
      if (result.error) throw Error(t.failed);
      // Turning it off must be noticed the next time they write.
      forgetWriteChoice();
      setAllowed(next);
    } catch {
      if (owner.current === expectedOwner) setError(t.failed);
      throw Error(t.failed);
    } finally {
      if (owner.current === expectedOwner) setBusy(false);
    }
  }
  return {
    allowed,
    busy,
    loaded,
    error: error === "load_failed" ? t.failed : error,
    save,
    onRetry: () => setRetry((n) => n + 1),
  };
}

const summaries = {
  en: "An external AI service translates conversations and checks community posts.",
  pt: "Um serviço externo de IA traduz conversas e analisa publicações.",
  es: "Un servicio externo de IA traduce conversaciones y revisa publicaciones.",
  ru: "Внешний сервис ИИ переводит разговоры и проверяет публикации.",
};
const details = {
  en: "How your content is used",
  pt: "Como seu conteúdo é usado",
  es: "Cómo se usa tu contenido",
  ru: "Как используется ваш контент",
};
export function CommunityAIChoice({
  language,
  allowed,
  busy,
  error,
  onChange,
  onRetry,
  compact = false,
}: {
  compact?: boolean;
  language: Language;
  allowed: boolean;
  busy: boolean;
  error?: string;
  onChange: () => void;
  onRetry?: () => void;
}) {
  const t = words[language];
  return (
    <Card>
      <Subheading>{t.title}</Subheading>
      {compact ? (
        <>
          <Body small>{summaries[language]}</Body>
          <Disclosure title={details[language]}>
            <Body small>{t.info}</Body>
          </Disclosure>
        </>
      ) : (
        <Body small>{t.info}</Body>
      )}
      {/* Say what the choice means before it is made, not after. */}
      <Body small>{WRITE_WORDS[language].card}</Body>
      <Notice text={error ?? ""} />
      {!!error && onRetry && (
        <TextAction
          title={
            {
              en: "Try again",
              pt: "Tentar novamente",
              es: "Intentar de nuevo",
              ru: "Попробовать ещё раз",
            }[language]
          }
          onPress={onRetry}
          disabled={busy}
        />
      )}
      {compact ? (
        <TextAction
          title={allowed ? t.revoke : t.agree}
          disabled={busy}
          onPress={onChange}
        />
      ) : (
        <Button
          secondary
          title={allowed ? t.revoke : t.agree}
          disabled={busy}
          onPress={onChange}
        />
      )}
    </Card>
  );
}

export default function CommunityAIPermission({
  language,
  onEnabled,
}: {
  language: Language;
  onEnabled?: () => void;
}) {
  const preference = useCommunityAIPreference(language);
  return (
    <CommunityAIChoice
      language={language}
      {...preference}
      busy={preference.busy || !preference.loaded}
      onChange={() =>
        void preference
          .save(!preference.allowed)
          .then(() => {
            if (!preference.allowed) onEnabled?.();
          })
          .catch(() => {})
      }
    />
  );
}
