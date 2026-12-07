import { useCallback, useEffect, useState } from "react";
import { Body, Button, Card, Heading, Notice } from "./quiet-ui";
import { useApp } from "../lib/state";
import { weekSuggest } from "../lib/week-together";

// Admin: groups members suggested, waiting for a decision. Approving puts the
// group in the list (with the person who suggested it already in it);
// declining tells them kindly. Only the title and one line are shown.
type Idea = { id: string; title: string; lead: string; language: string; createdAt: string };
const words = {
  en: { title: "Group ideas", approve: "Approve group", decline: "Decline", error: "Could not load group ideas. Please try again." },
  pt: { title: "Ideias de grupos", approve: "Aprovar grupo", decline: "Recusar", error: "Não foi possível carregar as ideias de grupos. Tente de novo." },
  es: { title: "Ideas de grupos", approve: "Aprobar grupo", decline: "Rechazar", error: "No se pudieron cargar las ideas de grupos. Inténtalo de nuevo." },
  ru: { title: "Идеи групп", approve: "Одобрить группу", decline: "Отклонить", error: "Не удалось загрузить идеи групп. Попробуйте ещё раз." },
};
export default function GroupSuggestionsReview() {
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
  if (!ideas.length && !error) return null;
  return <>
    <Heading>{`${t.title} · ${ideas.length}`}</Heading>
    <Notice text={error} />
    {ideas.map((idea) => <Card key={idea.id}>
      <Body>{idea.title}</Body>
      {!!idea.lead && <Body small>{idea.lead}</Body>}
      <Body small>{idea.language.toUpperCase()}</Body>
      <Button secondary title={t.approve} disabled={busy} onPress={() => void decide(idea.id, true)} />
      <Button secondary title={t.decline} disabled={busy} onPress={() => void decide(idea.id, false)} />
    </Card>)}
  </>;
}
