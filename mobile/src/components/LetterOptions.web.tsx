import { useState, useEffect } from "react";
import { backend } from "../lib/backend";
import { useSignedIn } from "../lib/account";
import { Card, Subheading, Body, Button, Chip } from "./quiet-ui";

const labels: Record<string, string[]> = {
  en: [
    "Email preferences",
    "Choose what you want to receive at your verified sign-in address. Clear all and save to unsubscribe.",
    "Save email preferences",
    "Saved",
    "Try again",
    "Reflections and discussions",
    "News and feedback",
    "Offers",
    "Reminders after 7 and 21 days away",
    "My gatherings · 24 hours and 15 minutes before",
    "Discussion replies · daily digest",
    "Prayer · daily for 7 days",
    "Bible study · daily for 7 days",
  ],
  pt: [
    "Preferências de e-mail",
    "Escolha o que receber no e-mail verificado da sua conta. Desmarque tudo e salve para cancelar.",
    "Salvar preferências de e-mail",
    "Salvo",
    "Tente novamente",
    "Reflexões e discussões",
    "Novidades e pesquisas",
    "Ofertas",
    "Lembretes após 7 e 21 dias sem entrar",
    "Meus encontros · 24 horas e 15 minutos antes",
    "Respostas nas discussões · resumo diário",
    "Oração · 7 dias seguidos",
    "Estudo bíblico · 7 dias seguidos",
  ],
  es: [
    "Preferencias de correo",
    "Elige qué recibir en el correo verificado de tu cuenta. Desmarca todo y guarda para cancelar.",
    "Guardar preferencias de correo",
    "Guardado",
    "Inténtalo de nuevo",
    "Reflexiones y debates",
    "Novedades y encuestas",
    "Ofertas",
    "Recordatorios tras 7 y 21 días de ausencia",
    "Mis encuentros · 24 horas y 15 minutos antes",
    "Respuestas en debates · resumen diario",
    "Oración · 7 días seguidos",
    "Estudio bíblico · 7 días seguidos",
  ],
  ru: [
    "Настройки рассылки",
    "Выберите письма для подтверждённой почты вашего аккаунта. Чтобы отписаться, снимите все отметки и сохраните.",
    "Сохранить настройки рассылки",
    "Сохранено",
    "Попробуйте снова",
    "Размышления и обсуждения",
    "Новости и опросы",
    "Предложения",
    "Напоминания после 7 и 21 дня отсутствия",
    "Мои встречи · за сутки и за 15 минут",
    "Ответы в обсуждениях · раз в день",
    "Молитва · ежедневно 7 дней",
    "Изучение Библии · ежедневно 7 дней",
  ],
};
const keys = [
  "letters",
  "news",
  "offers",
  "pause",
  "gather",
  "replies",
  "prayer",
  "study",
];
export default function LetterOptions({ lang }: { lang: string }) {
  const signed = useSignedIn();
  const [list, set] = useState<string[] | null>(null);
  const [status, show] = useState("");
  const [busy, wait] = useState(false);
  const [title, body, save, ok, fail, ...names] = labels[lang] || labels.en;
  useEffect(() => {
    let current = true;
    set(null);
    if (signed && backend)
      void backend.functions
        .invoke("letters", { body: { action: "options", lang } })
        .then(({ data }) => {
          if (current && Array.isArray(data?.choices)) set(data.choices);
        });
    return () => {
      current = false;
    };
  }, [signed, lang]);
  if (!signed || !list) return null;
  const persist = async () => {
    wait(true);
    try {
      const result = await backend?.functions.invoke("letters", {
        body: {
          action: "options",
          lang,
          choices: list,
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      });
      show(result?.data?.ok ? ok : fail);
    } catch {
      show(fail);
    } finally {
      wait(false);
    }
  };
  return (
    <Card>
      <Subheading>{title}</Subheading>
      <Body small>{body}</Body>
      {keys.map((k, i) => (
        <Chip
          key={k}
          title={names[i]}
          selected={list.includes(k)}
          onPress={() => {
            if (busy) return;
            show("");
            set(
              list.includes(k)
                ? list.filter((x) => x !== k)
                : [
                    ...list.filter(
                      (x) =>
                        !(
                          (k === "study" && x === "prayer") ||
                          (k === "prayer" && x === "study")
                        ),
                    ),
                    k,
                  ],
            );
          }}
        />
      ))}
      <Button title={save} disabled={busy} onPress={() => void persist()} />
      {status && <Body>{status}</Body>}
    </Card>
  );
}
