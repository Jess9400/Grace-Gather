import { useCallback, useEffect, useState } from "react";
import { Body, Button, Card, Heading, Notice } from "./quiet-ui";
import { useApp } from "../lib/state";
import { weekSuggest } from "../lib/week-together";

// Admin: groups members suggested, waiting for a decision. Approving puts the
// group in the list (with the person who suggested it already in it);
// declining tells them kindly. Only the title and one line are shown.
type Idea = { id: string; title: string; lead: string; language: string; createdAt: string };
const words = {
  en: { title: "Group ideas", approve: "Approve group", decline: "Decline", error: "Could not load group ideas. Please try again.", empty: "No group ideas waiting.", intro: "Approved, an idea appears among the groups with the person who suggested it already in it. Declined, they get a kind thank-you." },
  pt: { title: "Ideias de grupos", approve: "Aprovar grupo", decline: "Recusar", error: "Não foi possível carregar as ideias de grupos. Tente de novo.", empty: "Nenhuma ideia de grupo aguardando.", intro: "Aprovada, a ideia aparece entre os grupos com quem a sugeriu já dentro. Recusada, a pessoa recebe um agradecimento carinhoso." },
  es: { title: "Ideas de grupos", approve: "Aprobar grupo", decline: "Rechazar", error: "No se pudieron cargar las ideas de grupos. Inténtalo de nuevo.", empty: "No hay ideas de grupos pendientes.", intro: "Aprobada, la idea aparece entre los grupos con quien la sugirió ya dentro. Rechazada, la persona recibe un agradecimiento amable." },
  ru: { title: "Идеи групп", approve: "Одобрить группу", decline: "Отклонить", error: "Не удалось загрузить идеи групп. Попробуйте ещё раз.", empty: "Нет идей групп на проверке.", intro: "После одобрения идея появится среди групп, и автор уже будет в группе. При отказе автор получит тёплое спасибо." },
};
// `always` (its own Admin section) shows "No group ideas waiting" when empty.
export default function GroupSuggestionsReview({ always = false }: { always?: boolean }) {
  const { profile } = useApp();
  const t = words[profile.language];
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setIdeas(await weekSuggest<Idea[]>("review_list"));
      setError("");
    } catch (e) {
      // A server without suggestions yet: nothing to show.
      if (e instanceof Error && /invalid_action|week_suggest|function/i.test(e.message)) setIdeas([]);
      else setError(t.error);
    }
  }, [t.error]);
  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), 15000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [load]);
  async function decide(id: string, approve: boolean) {
    setBusy(true);
    try {
      await weekSuggest("review", { id, approve }).catch((e) => {
        if (!(e instanceof Error && e.message.includes("already_reviewed"))) throw e;
      });
      await load();
    } catch { setError(t.error); } finally { setBusy(false); }
  }
  if (!ideas.length && !error && !always) return null;
  return <>
    <Heading>{always ? t.title : `${t.title} · ${ideas.length}`}</Heading>
    {always && <Body small>{t.intro}</Body>}
    <Notice text={error} />
    {always && !ideas.length && !error && <Body>{t.empty}</Body>}
    {ideas.map((idea) => <Card key={idea.id}>
      <Body>{idea.title}</Body>
      {!!idea.lead && <Body small>{idea.lead}</Body>}
      <Body small>{idea.language.toUpperCase()}</Body>
      <Button secondary title={t.approve} disabled={busy} onPress={() => void decide(idea.id, true)} />
      <Button secondary title={t.decline} disabled={busy} onPress={() => void decide(idea.id, false)} />
    </Card>)}
  </>;
}
