import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { Body, colors } from "./quiet-ui";
import { StudyAction } from "./StudyControls";
import SharedNoteThread from "./SharedNoteThread";
import {
  studyNotebook,
  type PlanInvite,
  type SharedStudyNote,
} from "../lib/study-notebook";
import proCopy from "../lib/pro-study-preview.json";
import workspace from "../lib/study-workspace-copy.json";
import type { Language } from "../lib/content";

// The same shared copies and comments as the notebook, scoped to this accepted
// room. Never fetch private notes to fill a shared-reading empty state.
export default function SharedReadingNotes({
  language,
  room,
  rooms,
  onPublic,
  onOpenPlan,
}: {
  language: Language;
  room: PlanInvite | null;
  rooms: PlanInvite[];
  onPublic: () => void;
  onOpenPlan?: (plan: PlanInvite) => void;
}) {
  const w = workspace[language],
    p = proCopy[language];
  const [rows, setRows] = useState<
    (SharedStudyNote & { invitation: string })[]
  >([]);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(false),
    [more, setMore] = useState(false);
  const offset = useRef(0),
    sequence = useRef(0);
  const roomId = room?.id;
  const load = useCallback(
    async (skip = 0) => {
      const ticket = ++sequence.current;
      setBusy(true);
      setError(false);
      try {
        const next = await studyNotebook<
          (SharedStudyNote & { invitation: string })[]
        >(roomId ? "shared" : "shared_all", {
          ...(roomId ? { invitation: roomId } : {}),
          offset: skip,
        });
        if (ticket !== sequence.current) return;
        setRows((old) =>
          skip ? [...old, ...next.slice(0, 10)] : next.slice(0, 10),
        );
        offset.current = skip + 10;
        setMore(next.length > 10 && skip < 5000);
      } catch {
        if (ticket === sequence.current) setError(true);
      } finally {
        if (ticket === sequence.current) setBusy(false);
      }
    },
    [roomId],
  );
  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => {
      if (live) return load();
    });
    return () => {
      live = false;
    };
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => {
      // Refresh visible copies without remounting comment composers or resetting
      // the number of pages the reader opened.
      if (AppState.currentState !== "active" || offset.current > 10) return;
      void load();
    }, 30000);
    return () => clearInterval(timer);
  }, [load]);
  return (
    <View style={{ gap: 16 }}>
      {rows.map((note) => {
        const plan = !room
          ? rooms.find(
              (r) => r.id === note.invitation && r.status === "accepted",
            )
          : undefined;
        return (
          <View
            key={`${note.invitation}:${note.id}`}
            style={{ paddingVertical: 4 }}
          >
            <SharedNoteThread
              note={note}
              invitation={note.invitation}
              language={language}
              context={plan ? p.planTitles[plan.plan] : undefined}
              onOpenPlan={
                plan && onOpenPlan ? () => onOpenPlan(plan) : undefined
              }
              onPublic={onPublic}
              onUnshare={
                note.mine
                  ? () => {
                      void studyNotebook("unshare", {
                        invitation: note.invitation,
                        note: note.id,
                      })
                        .then(() => load())
                        .catch(() => setError(true));
                    }
                  : undefined
              }
            />
          </View>
        );
      })}
      {!busy && !error && !rows.length && <Body small>{w.emptyShared}</Body>}
      {busy && <ActivityIndicator color={colors.goldInk} />}
      {error && (
        <>
          <Body small>{w.loadError}</Body>
          <StudyAction
            secondary
            title={w.tryAgain}
            onPress={() => void load()}
          />
        </>
      )}
      {more && !busy && (
        <StudyAction
          secondary
          title={w.more}
          onPress={() => void load(offset.current)}
        />
      )}
    </View>
  );
}
