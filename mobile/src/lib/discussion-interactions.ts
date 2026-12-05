import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { backend, requireUser } from "./backend";
import type { Topic } from "./discussion-model";

type Interaction = { id: string; likes: number; liked: boolean; saved: boolean };
type InteractionKind = "like" | "save";
type Cursor = { before: string; id: string };
type SavedPage = { topics: Topic[]; nextCursor: Cursor | null };
const listeners = new Set<() => void>();

export function useDiscussionInteractions(userId: string | null, ids: string[]) {
  const key = ids.join("|");
  const [snapshot, setSnapshot] = useState<{ owner: string; rows: Record<string, Interaction> } | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [issue, setIssue] = useState<{ owner: string; message: string } | null>(null);
  const inFlight = useRef(new Set<string>());
  const state = snapshot?.owner === userId ? snapshot.rows : {};

  useFocusEffect(useCallback(() => {
    if (!backend || !userId || !key) return;
    const client = backend;
    const owner = userId;
    const requestedIds = key.split("|");
    let current = true;
    let generation = 0;
    async function reload() {
      const ticket = ++generation;
      const chunks = Array.from({ length: Math.ceil(requestedIds.length / 30) },
        (_, index) => requestedIds.slice(index * 30, index * 30 + 30));
      const results = await Promise.all(chunks.map((page) =>
        client.rpc("discussion_interaction_counts", { p_topics: page }),
      ));
      if (!current || ticket !== generation) return;
      const failure = results.find((item) => item.error)?.error;
      if (failure) {
        if (failure.code !== "PGRST202") setIssue({ owner, message: "Could not load discussion actions." });
        return;
      }
      setIssue((old) => old?.owner === owner && old.message === "Could not load discussion actions." ? null : old);
      const rows = results.flatMap((item) => (item.data ?? []) as Interaction[]);
      setSnapshot({ owner, rows: Object.fromEntries(rows.map((item) => [item.id, item])) });
    }
    const refresh = () => void reload().catch(() => {
      if (current) setIssue({ owner, message: "Could not load discussion actions." });
    });
    listeners.add(refresh);
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      current = false;
      listeners.delete(refresh);
      clearInterval(timer);
    };
  }, [key, userId]));

  async function toggle(id: string, kind: InteractionKind) {
    const row = state[id];
    if (!row || !userId || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setPending((ids) => [...ids, id]);
    setIssue(null);
    const enabled = !(kind === "like" ? row.liked : row.saved);
    try {
      const { client, user } = await requireUser();
      if (user.id !== userId) return;
      const { error } = await client.rpc("discussion_set_interaction", {
        p_topic: id, p_kind: kind, p_active: enabled,
      });
      if (error) throw error;
      setSnapshot((old) => {
        if (old?.owner !== userId || !old.rows[id]) return old;
        const latest = old.rows[id];
        const updated = kind === "save"
          ? { ...latest, saved: enabled }
          : { ...latest, liked: enabled, likes: Math.max(0, latest.likes + Number(enabled) - Number(latest.liked)) };
        return { owner: userId, rows: { ...old.rows, [id]: updated } };
      });
      listeners.forEach((refresh) => refresh());
    } catch {
      setIssue({ owner: userId, message: "Could not update this discussion. Please try again." });
    } finally {
      inFlight.current.delete(id);
      setPending((ids) => ids.filter((item) => item !== id));
    }
  }

  return { state, pending, toggle, error: issue?.owner === userId ? issue.message : "" };
}

export function useSavedDiscussions(userId: string | null) {
  const [snapshot, setSnapshot] = useState<(SavedPage & { owner: string }) | null>(null);
  const [issue, setIssue] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef(0);
  const appending = useRef(false);
  const saved = snapshot?.owner === userId ? snapshot : null;

  const load = useCallback(async (cursor: Cursor | null = null) => {
    if (!userId || !backend) return;
    const ticket = ++request.current;
    try {
      const { data, error } = await backend.rpc("discussion_saved_topics", {
        p_before: cursor?.before ?? null,
        p_id: cursor?.id ?? null,
      });
      if (ticket !== request.current) return;
      if (error?.code === "PGRST202") return;
      if (error) throw error;
      const page = data as SavedPage;
      setSnapshot((old) => ({
        owner: userId,
        topics: cursor && old?.owner === userId ? [...old.topics, ...page.topics] : page.topics,
        nextCursor: page.nextCursor,
      }));
      setIssue(null);
    } catch {
      if (ticket === request.current) setIssue(userId);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    const refresh = () => void load();
    listeners.add(refresh);
    refresh();
    return () => {
      listeners.delete(refresh);
      request.current++;
    };
  }, [load]));

  async function loadMore() {
    if (!saved?.nextCursor || appending.current) return;
    appending.current = true;
    setLoadingMore(true);
    try {
      await load(saved.nextCursor);
    } finally {
      appending.current = false;
      setLoadingMore(false);
    }
  }

  return {
    topics: saved?.topics ?? [],
    hasMore: !!saved?.nextCursor,
    loadingMore,
    loadMore,
    error: issue && issue === userId ? "Could not load saved discussions." : "",
  };
}
