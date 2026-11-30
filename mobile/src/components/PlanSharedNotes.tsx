import { useCallback, useEffect, useState } from "react";
import { View, Pressable, Text, ScrollView } from "react-native";
import { Body, colors } from "./quiet-ui";
import { StudyAction } from "./StudyControls";
import SharedNoteThread from "./SharedNoteThread";
import {
  studyNotebook,
  type PlanInvite,
  type SharedStudyNote,
} from "../lib/study-notebook";
import { collaborationCopy } from "../lib/study-collaboration-copy";
import workspace from "../lib/study-workspace-copy.json";
import type { Language } from "../lib/content";
export default function PlanSharedNotes({
  plan,
  verse,
  reference,
  language,
  onPublic,
  onManage,
}: {
  plan: number;
  verse: string;
  reference: string;
  language: Language;
  onPublic?: () => void;
  onManage?: () => void;
}) {
  const c = collaborationCopy(language);
  const w = workspace[language];
  const [partner, setPartner] = useState<string | null>(null);
  const [invites, setInvites] = useState<PlanInvite[]>([]),
    [notes, setNotes] = useState<(SharedStudyNote & { invitation: string })[]>(
      [],
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [saved, setSaved] = useState(false),
    [expanded, setExpanded] = useState(false);
  const load = useCallback(async () => {
    const accepted = (await studyNotebook<PlanInvite[]>("invitations")).filter(
      (i) => i.plan === plan && i.status === "accepted",
    );
    const shared = await Promise.all(
      accepted.map(async (i) =>
        (
          await studyNotebook<SharedStudyNote[]>("shared", { invitation: i.id })
        ).map((n) => ({ ...n, invitation: i.id })),
      ),
    );
    setInvites(accepted);
    setPartner((old) =>
      accepted.some((i) => i.id === old) ? old : (accepted[0]?.id ?? null),
    );
    setNotes(shared.flat());
  }, [plan]);
  useEffect(() => {
    void Promise.resolve()
      .then(() => load())
      .catch(() => setError(true));
  }, [load]);
  async function share(invite: PlanInvite) {
    if (busy) return;
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      await studyNotebook("share", {
        invitation: invite.id,
        kind: "plan",
        context: String(plan),
        verse,
      });
      await load();
      setSaved(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const partnerNotes = notes.filter((note) => note.invitation === partner);
  return (
    <View style={{ gap: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingVertical: 12,
        }}
      >
        <Text style={{ color: colors.goldInk, fontWeight: "600" }}>
          {c.shared}
          {partnerNotes.length ? ` · ${partnerNotes.length}` : ""}
        </Text>
        <Text style={{ color: colors.muted }}>{expanded ? "⌃" : "⌄"}</Text>
      </Pressable>
      {expanded && (
        <>
          {onManage && (
            <StudyAction
              secondary
              icon="people-outline"
              title={w.sharedReading}
              onPress={onManage}
            />
          )}
          {invites.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {invites.map((invite) => (
                  <Pressable
                    key={invite.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: partner === invite.id }}
                    onPress={() => {
                      setPartner(invite.id);
                      setSaved(false);
                    }}
                    style={{
                      minHeight: 44,
                      justifyContent: "center",
                      paddingHorizontal: 16,
                      borderRadius: 22,
                      backgroundColor:
                        partner === invite.id ? colors.green : colors.white,
                    }}
                  >
                    <Text
                      style={{
                        color:
                          partner === invite.id ? colors.paper : colors.ink,
                      }}
                    >
                      {invite.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          )}
          <Body small>
            {reference} · {c.private}
          </Body>
          {!partnerNotes.length && <Body small>{c.noShared}</Body>}
          {invites
            .filter((i) => i.id === partner)
            .map((i) => (
              <StudyAction
                key={i.id}
                secondary
                title={`${c.share} · ${i.name}`}
                loading={busy}
                onPress={() => void share(i)}
              />
            ))}
          {saved && <Body small>{c.saved}</Body>}
          {error && <Body small>{c.error}</Body>}
          {partnerNotes.map((n) => (
            <View
              key={`${n.invitation}:${n.id}`}
              style={{ gap: 10, paddingVertical: 14 }}
            >
              <Body small>
                {n.reference} · {n.name}
              </Body>
              <Body>{n.body}</Body>
              <SharedNoteThread
                note={n}
                invitation={n.invitation}
                language={language}
                onPublic={onPublic}
              />
            </View>
          ))}
        </>
      )}
    </View>
  );
}
