import { useEffect, useRef, useState } from "react";
import { backend } from "./backend";
import type { Language } from "./content";

export type TranslationItem = {
  id: string;
  text: string;
  source: "comment" | "community_title" | "community_body" | "friend_message";
  reference?: string;
};

// Kept only in the mounted screen's memory; translations are never persisted.
export function useConversationTranslations(
  items: TranslationItem[],
  language: Language,
  sharedTopic?: string,
) {
  const [result, setResult] = useState<{
    scope: string;
    translations: Record<string, string>;
  }>({ scope: "", translations: {} });
  const [failureScope, setFailureScope] = useState("");
  const cache = useRef(new Map<string, string>());
  const signature = JSON.stringify(items);
  const scope = JSON.stringify([sharedTopic, language, signature]);
  useEffect(() => {
    let active = true;
    const current = JSON.parse(signature) as TranslationItem[];
    const wanted = current.filter(
      (item) => item.text.trim() && item.text.length <= 2000,
    );
    const missing = wanted.filter(
      (item) => !cache.current.has(JSON.stringify([sharedTopic, language, item.source, item.reference, item.id, item.text])),
    );
    const render = () => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const item of wanted) {
        const value = cache.current.get(JSON.stringify([sharedTopic, language, item.source, item.reference, item.id, item.text]));
        if (value !== undefined) next[item.id] = value;
      }
      setResult({ scope, translations: next });
    };
    void Promise.resolve().then(async () => {
      if (!active) return;
      render();
      setFailureScope("");
      if (!missing.length) return;
      if (!backend) {
        setFailureScope(scope);
        return;
      }
      const client = backend;
      const load = async (chunk: TranslationItem[], retry: boolean): Promise<boolean> => {
        try {
          const response = await client.functions.invoke(sharedTopic ? "translate-discussion" : "translate-conversation", {
            body: { language, topic: sharedTopic, items: chunk.map((item) => ({source:item.source,id:item.reference ?? item.id})) },
          });
          if (!active) return false;
          if (response.error) {
            const status = response.error.context?.status;
            if (retry && ([502, 503, 504].includes(status) || response.error.name === "FunctionsFetchError")) {
              await new Promise(resolve => setTimeout(resolve, 800));
              return active && load(chunk, false);
            }
            return false;
          }
          const values = response.data?.translations;
          if (!Array.isArray(values) || !values.every(value =>
            typeof value?.id === "string" && typeof value.source === "string" && typeof value.text === "string"
          )) return false;
          for (const item of chunk) {
            const match = values.find(value => value.id === (item.reference ?? item.id) && value.source === item.source);
            cache.current.set(
              JSON.stringify([sharedTopic, language, item.source, item.reference, item.id, item.text]),
              match?.text ?? item.text,
            );
          }
          render();
          return true;
        } catch {
          return false;
        }
      };
      // Commit each successful batch independently, including after a failed batch.
      let failed = false;
      for (let index = 0; index < missing.length && active; index += 18) {
        const chunks = [0, 6, 12]
          .map(offset => missing.slice(index + offset, index + offset + 6))
          .filter(chunk => chunk.length);
        const results = await Promise.all(chunks.map(chunk => load(chunk, true)));
        if (results.includes(false)) failed = true;
      }
      if (active && failed) setFailureScope(scope);
    });
    return () => {
      active = false;
    };
  }, [signature, language, scope, sharedTopic]);
  return {
    translations: result.scope === scope ? result.translations : {},
    unavailable: failureScope === scope,
  };
}

export function translationCopy(
  language: string,
  key: "notice" | "privateNotice" | "original" | "translated" | "unavailable",
) {
  const copy = {
    en: {
      notice: "Translations use an external AI service when people have agreed.",
      privateNotice:
        "Messages are translated when both people allow AI translation.",
      original: "See original",
      translated: "See translation",
      unavailable: "Translation unavailable. Original shown.",
    },
    pt: {
      notice: "As traduções usam um serviço externo de IA com a concordância das pessoas.",
      privateNotice:
        "As mensagens são traduzidas quando as duas pessoas permitem a tradução por IA.",
      original: "Ver original",
      translated: "Ver tradução",
      unavailable: "Tradução indisponível. Texto original exibido.",
    },
    es: {
      notice:
        "Las traducciones usan un servicio externo de IA con el consentimiento de las personas.",
      privateNotice:
        "Los mensajes se traducen cuando ambas personas permiten la traducción con IA.",
      original: "Ver original",
      translated: "Ver traducción",
      unavailable: "Traducción no disponible. Se muestra el original.",
    },
    ru: {
      notice:
        "Переводы делает внешний сервис ИИ — только с согласия участников.",
      privateNotice:
        "Сообщения переводятся, если оба собеседника разрешили перевод с помощью ИИ.",
      original: "Показать оригинал",
      translated: "Показать перевод",
      unavailable: "Перевод недоступен. Показан оригинал.",
    },
  } as const;
  return (copy[language as keyof typeof copy] ?? copy.en)[key];
}
