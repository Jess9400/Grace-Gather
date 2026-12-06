import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Body, Button, Card, Chip, Notice, Row, Subheading } from "./quiet-ui";
import { enableReminder, remindersEnabled } from "../lib/notifications";
import { getItem, setItem } from "../lib/storage";
import { track } from "../lib/analytics";
import type { Language } from "../lib/content";

// Offered once, under the first verse someone receives: a short word each
// evening at a time they choose. Never after a support card, never on the
// web, and never again once they have answered (yes or not now). It can be
// changed any time in Profile.
const ANSWERED = "evening-offer-answered";
const times = [19, 20, 21];
const words: Record<Language, { title: string; body: string; yes: string; no: string; done: string }> = {
  en: {
    title: "A word each evening?",
    body: "A short reading or question at a time you choose. You can turn it off in Profile at any time.",
    yes: "Yes, remind me",
    no: "Not now",
    done: "Done. See you this evening.",
  },
  pt: {
    title: "Uma palavra a cada noite?",
    body: "Uma leitura curta ou uma pergunta, no horário que você escolher. Você pode desativar no Perfil quando quiser.",
    yes: "Sim, quero lembrete",
    no: "Agora não",
    done: "Pronto. Até mais à noite.",
  },
  es: {
    title: "¿Una palabra cada noche?",
    body: "Una lectura breve o una pregunta a la hora que elijas. Puedes desactivarlo en el Perfil cuando quieras.",
    yes: "Sí, recuérdamelo",
    no: "Ahora no",
    done: "Listo. Hasta esta noche.",
  },
  ru: {
    title: "Слово каждый вечер?",
    body: "Короткое чтение или вопрос в удобное для вас время. Отключить можно в Профиле в любой момент.",
    yes: "Да, напоминать",
    no: "Не сейчас",
    done: "Готово. До вечера.",
  },
};
const label = (hour: number, language: Language) =>
  new Date(2026, 0, 1, hour).toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });

export default function EveningReminderOffer({ language }: { language: Language }) {
  const w = words[language] ?? words.en;
  const [show, setShow] = useState(false);
  const [hour, setHour] = useState(20);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    void Promise.all([getItem(ANSWERED), remindersEnabled()])
      .then(([answered, on]) => {
        if (active) setShow(!answered && !on);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  if (done) return <Body small>{w.done}</Body>;
  if (!show) return null;
  const answer = async (yes: boolean) => {
    setBusy(true);
    setNotice("");
    try {
      if (yes) await enableReminder(language, { hour, minute: 0 });
      await setItem(ANSWERED, "1");
      track(yes ? "reminder_enabled" : "reminder_offer_declined", yes ? { hour } : undefined);
      setShow(false);
      setDone(yes);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <Subheading>{w.title}</Subheading>
      <Body small>{w.body}</Body>
      <Row>
        {times.map((h) => (
          <Chip compact key={h} title={label(h, language)} selected={hour === h} onPress={() => setHour(h)} />
        ))}
      </Row>
      <Notice text={notice} />
      <View style={{ gap: 10 }}>
        <Button title={w.yes} loading={busy} onPress={() => void answer(true)} />
        <Button title={w.no} secondary disabled={busy} onPress={() => void answer(false)} />
      </View>
    </Card>
  );
}
