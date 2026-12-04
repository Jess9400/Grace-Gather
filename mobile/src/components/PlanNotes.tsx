import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Body, colors } from "./quiet-ui";
import { StudyLink } from "./StudyControls";
import SharedNoteThread from "./SharedNoteThread";
import VerseNotes from "./VerseNotes";
import {
  studyNotebook,
  type PlanInvite,
  type SharedStudyNote,
  type StudyNote,
} from "../lib/study-notebook";
import { useCommunity } from "../lib/discussion-state";
import { planNotesCopy, readerNames } from "../lib/plan-notes-copy";
import type { Language } from "../lib/content";

type Shared = SharedStudyNote & { invitation: string };

// The note for one day of a reading plan.
//
// Read alone, it is private, as every note is. Read together with friends,
// a note saved here is shared with them, and the note box says so by name,
// with a switch to keep that one note private. A note that already existed
// and was never shared stays private until its switch is turned on, so
// nothing written earlier is shared by surprise.
export default function PlanNotes({
  plan,
  verse,
  reference,
  language,
  onSaved,
  onPublic,
  onManage,
}: {
  plan: number;
  verse: string;
  reference: string;
  language: Language;
  onSaved?: () => void;
  onPublic?: () => void;
  onManage?: () => void;
}) {
  const c = planNotesCopy(language);
  const { userId } = useCommunity();
  const [partners, setPartners] = useState<PlanInvite[]>([]);
  const [shared, setShared] = useState<Shared[]>([]);
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  // What the reader chose with the switch; null until they touch it.
  const [choice, setChoice] = useState<boolean | null>(null);
  const ticket = useRef(0);
  const load = useCallback(async () => {
    const turn = ++ticket.current;
    const accepted = (await studyNotebook<PlanInvite[]>("invitations")).filter(
      (invite) => invite.plan === plan && invite.status === "accepted",
    );
    const [note, rows] = await Promise.all([
      studyNotebook<StudyNote | null>("note", {
        verse,
        kind: "plan",
        context: String(plan),
      }),
      Promise.all(
        accepted.map(async (invite) =>
          (
            await studyNotebook<SharedStudyNote[]>("shared", {
              invitation: invite.id,
            })
          ).map((row) => ({ ...row, invitation: invite.id })),
        ),
      ),
    ]);
    if (turn !== ticket.current) return null;
    const here = rows.flat().filter((row) => row.verse === verse);
    setPartners(accepted);
    setShared(here);
    setSaved(!!note?.body);
    setReady(true);
    return { accepted, here, saved: !!note?.body };
  }, [plan, verse]);
  useEffect(() => {
    void Promise.resolve()
      .then(() => load())
      .catch(() => setError(true));
  }, [load]);
  const mine = shared.filter((row) => row.mine);
  // A new note is shared; an existing one keeps the state it already has.
  const on = choice ?? (saved ? mine.length > 0 : true);
  const apply = async (share: boolean) => {
    setBusy(true);
    setError(false);
    try {
      const now = await load();
      if (!now) return;
      const own = now.here.filter((row) => row.mine);
      if (share && now.saved)
        await Promise.all(
          now.accepted.map((invite) =>
            studyNotebook("share", {
              invitation: invite.id,
              kind: "plan",
              context: String(plan),
              verse,
            }),
          ),
        );
      else if (own.length)
        await Promise.all(
          own.map((row) =>
            studyNotebook("unshare", {
              invitation: row.invitation,
              note: row.id,
            }),
          ),
        );
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const names = readerNames(
    partners.flatMap((invite) =>
      invite.group
        ? (invite.members ?? [])
            .filter(
              (member) =>
                member.status === "accepted" && member.peer !== userId,
            )
            .map((member) => member.name)
        : [invite.name],
    ),
    language,
  );
  const together = ready && partners.length > 0;
  return (
    <View style={{ gap: 14 }}>
      <VerseNotes
        kind="plan"
        contextId={String(plan)}
        verse={verse}
        reference={reference}
        language={language}
        audience={
          together
            ? {
                label: on
                  ? c.sharedWith.replace("{names}", names || c.partners)
                  : c.onlyYou,
                on,
                busy,
                onChange: (next) => {
                  setChoice(next);
                  // An unsaved note has nothing to share yet; saving does it.
                  if (saved) void apply(next);
                },
              }
            : undefined
        }
        onSaved={() => {
          onSaved?.();
          if (!partners.length) return;
          // Hold the label steady while the note goes out.
          setChoice(on);
          void apply(on);
        }}
      />
      {error && <Body small>{c.error}</Body>}
      {together && shared.length > 0 && (
        <>
          <Text
            style={{
              color: colors.goldInk,
              fontSize: 12,
              letterSpacing: 1.2,
              fontWeight: "600",
              textTransform: "uppercase",
            }}
          >
            {c.onThisReading}
          </Text>
          {shared.map((row) => (
            <SharedNoteThread
              key={`${row.invitation}:${row.id}`}
              note={row}
              invitation={row.invitation}
              language={language}
              onPublic={onPublic}
            />
          ))}
        </>
      )}
      {ready && onManage && (
        <StudyLink
          icon="people-outline"
          title={together ? c.readingPartners : c.readWithFriend}
          onPress={onManage}
        />
      )}
    </View>
  );
}
