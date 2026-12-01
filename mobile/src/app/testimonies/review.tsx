import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Card,
  Subheading,
  Button,
  Field,
  Notice,
  Busy,
} from "../../components/community-ui";
import { testimony, Testimony } from "../../lib/discover";
import SafetyReviewBadge, { SafetyReviewUnavailable, useSafetyReviewIds } from "../../components/SafetyReviewBadge";
export default function Review() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { ids: priorityIds, failed: priorityFailed } = useSafetyReviewIds("testimonies", true);
  const [items, setItems] = useState<Testimony[]>([]),
    [reasons, setReasons] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const queue = await testimony("queue");
      setItems(id ? [await testimony("read", { id })] : queue);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => {
    if (busy || id) return;
    let active = true;
    let pending = false;
    const refresh = () => {
      if (pending || AppState.currentState !== "active") return;
      pending = true;
      void testimony("queue").then(queue => { if (active) setItems(queue); })
        .catch(() => { /* Manual review remains available if refresh fails. */ })
        .finally(() => { pending = false; });
    };
    const timer = setInterval(refresh, 10000);
    const listener = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { active = false; clearInterval(timer); listener.remove(); };
  }, [busy, id]);
  async function review(item: Testimony, decision: string) {
    setBusy(true);
    try {
      await testimony(decision === "hide" ? "hide" : "review", {
        id: item.id,
        revision: item.revision,
        decision,
        reason: reasons[item.id] ?? "",
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen back home keyboardAware>
      <Heading>Testimony review</Heading>
      <Body small>
        Review the author’s words, privacy, safety and source claims. Approval
        never rewrites their text. Rejection notes are visible only to the
        author and moderators.
      </Body>
      <Notice text={error} />
      {priorityFailed && <SafetyReviewUnavailable />}
      {busy && <Busy />}
      {!busy && !error && !items.length && (
        <Body>No testimonies await review.</Body>
      )}
      {items.filter(Boolean).sort((a, b) => Number(priorityIds.includes(b.id)) - Number(priorityIds.includes(a.id))).map((item) => (
        <Card key={item.id}>
          {priorityIds.includes(item.id) && <SafetyReviewBadge />}
          <Body small>
            {item.status} · revision {item.revision} ·{" "}
            {item.anonymous ? "Anonymous to readers" : item.display_name}
          </Body>
          <Subheading>{item.title}</Subheading>
          <Body>{item.body}</Body>
          <Body small>{item.tags.join(" · ")}</Body>
          <Field
            label="Private explanation to author"
            multiline
            value={reasons[item.id] ?? ""}
            onChangeText={(text) =>
              setReasons((r) => ({ ...r, [item.id]: text }))
            }
            maxLength={2000}
          />
          {item.status === "pending" && (
            <Button
              title="Approve and publish this version"
              disabled={busy}
              onPress={() => void review(item, "approve")}
            />
          )}
          <Button
            secondary
            title={
              item.status === "published"
                ? "Remove from Discover"
                : "Reject this version"
            }
            disabled={busy || (reasons[item.id]?.trim().length ?? 0) < 5}
            onPress={() =>
              void review(item, item.status === "published" ? "hide" : "reject")
            }
          />
        </Card>
      ))}
    </Screen>
  );
}
