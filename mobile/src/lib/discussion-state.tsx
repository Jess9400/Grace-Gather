import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { backend } from "./backend";
import { WRITE_WORDS, mayWrite } from "./community-write";
import { useApp } from "./state";
import { NAME_NEEDED, isNameNeeded, usableName } from "./profile-name";
import {
  communityError,
  loadCommunity,
  saveCommunityAction,
  type CommunityClient,
} from "./discussion-api";
import {
  discussionReducer,
  initialDiscussions,
  type DiscussionState,
  type DiscussionAction,
} from "./discussion-model";
const demo = process.env.EXPO_PUBLIC_COMMUNITY_DEMO === "true" && !backend;
// Every new submission is screened; server failures leave it pending.
const automatic = true;
const empty = (): DiscussionState => ({
  topics: [],
  blocked: [],
  reports: [],
  nextId: 1,
});
const CommunityContext = createContext<{
  state: DiscussionState;
  demo: boolean;
  automatic: boolean;
  connected: boolean;
  userId: string | null;
  moderator: boolean;
  busy: boolean;
  error: string;
  limits?: { topics: number; repliesPerTopic: number };
  reload: (topic?: string, feed?: boolean, search?: string) => Promise<void>;
  loadMore: () => Promise<void>;
  hasMore: boolean;
  loadingMore: boolean;
  perform: (action: DiscussionAction, alias?: string, onSaving?: () => void) => Promise<boolean>;
  screen: (postId: string) => Promise<string>;
  moderate: (postId: string) => Promise<void>;
} | null>(null);
export function CommunityProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DiscussionState>(() =>
    demo ? initialDiscussions() : empty(),
  );
  const { profile } = useApp();
  const language = profile.language;
  const [userId, setUserId] = useState<string | null>(demo ? "you" : null);
  const [moderator, setModerator] = useState(demo),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [limits, setLimits] = useState<{
    topics: number;
    repliesPerTopic: number;
  }>();
  const [cursor, setCursor] = useState<{ before: string; id: string } | null>(
    null,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const paging = useRef(false);
  const feedMode = useRef(false);
  const feedSearch = useRef("");
  const request = useRef(0);
  const identity = useRef<string | null>(demo ? "you" : null),
    generation = useRef(0),
    active = useRef(true),
    working = useRef(false),
    selectedTopic = useRef<string | undefined>(undefined);
  const reload = useCallback(
    async (topic?: string, feed?: boolean, search?: string) => {
      if (feed !== undefined) {
        feedMode.current = feed;
        if (search === undefined) feedSearch.current = "";
      }
      if (search !== undefined)
        feedSearch.current = search.trim().slice(0, 100);
      if (!backend || !identity.current) return;
      selectedTopic.current = topic;
      const ticket = generation.current,
        uid = identity.current,
        loadId = ++request.current;
      try {
        const response =
          feedMode.current && !topic
            ? feedSearch.current.length >= 2
              ? await backend.rpc("community_feed_search", {
                  p_query: feedSearch.current,
                })
              : await backend.rpc("community_feed")
            : null;
        if (response?.error) throw response.error;
        const snapshot = response
          ? response.data
          : await loadCommunity(backend as unknown as CommunityClient, topic);
        const next = response?.data?.nextCursor ?? null;
        if (
          !active.current ||
          ticket !== generation.current ||
          loadId !== request.current ||
          snapshot.userId !== uid
        )
          return;
        setState({
          topics: snapshot.topics,
          blocked: snapshot.blocked,
          reports: snapshot.reports,
          nextId: 1,
        });
        setCursor(next);
        setModerator(snapshot.moderator);
        setLimits(snapshot.limits);
        setError("");
      } catch (e) {
        if (
          active.current &&
          ticket === generation.current &&
          loadId === request.current
        )
          setError(communityError(e));
      }
    },
    [],
  );
  async function loadMore() {
    if (!backend || !cursor || paging.current || !identity.current) return;
    paging.current = true;
    setLoadingMore(true);
    const ticket = generation.current,
      loadId = request.current,
      uid = identity.current;
    try {
      const { data, error } = await backend.rpc(
        feedSearch.current.length >= 2
          ? "community_feed_search"
          : "community_feed",
        {
          p_before: cursor.before,
          p_id: cursor.id,
          ...(feedSearch.current.length >= 2
            ? { p_query: feedSearch.current }
            : {}),
        },
      );
      if (error) throw error;
      if (
        !active.current ||
        ticket !== generation.current ||
        loadId !== request.current ||
        data.userId !== uid
      )
        return;
      setState((old) => ({
        ...old,
        topics: [
          ...old.topics,
          ...data.topics.filter(
            (t: { id: string }) => !old.topics.some((x) => x.id === t.id),
          ),
        ],
        blocked: data.blocked,
        reports: data.reports,
      }));
      const next = data.nextCursor;
      setCursor(next?.before === cursor.before && next?.id === cursor.id ? null : next);
      setError("");
    } catch (e) {
      if (
        active.current &&
        ticket === generation.current &&
        loadId === request.current
      )
        setError(communityError(e));
    } finally {
      paging.current = false;
      if (active.current) setLoadingMore(false);
    }
  }
  const invalidate = useCallback(() => {
    generation.current++;
  }, []);
  useEffect(() => {
    active.current = true;
    let observedAuth = false;
    function change(uid: string | null) {
      if (!active.current || identity.current === uid) return;
      invalidate();
      identity.current = uid;
      setUserId(uid);
      setState(empty());
      setModerator(false);
      setError("");
      setLimits(undefined);
      setCursor(null);
    }
    const subscription = backend?.auth.onAuthStateChange((_event, session) => {
      observedAuth = true;
      change(session?.user.id ?? null);
    });
    void backend?.auth
      .getSession()
      .then(({ data }) => {
        if (!observedAuth) change(data.session?.user.id ?? null);
      })
      .catch(() => {
        if (active.current) setError("Sign in to take part in Community.");
      });
    return () => {
      active.current = false;
      invalidate();
      subscription?.data.subscription.unsubscribe();
    };
  }, [invalidate]);
  const perform = useCallback(
    // `onSaving` is called once nothing stands in the way (name, consent) and
    // the post is on its way, so a screen can show it at once.
    async (action: DiscussionAction, alias = "You", onSaving?: () => void) => {
      if (working.current) return false;
      if (demo) {
        setState((s) => discussionReducer(s, action));
        return true;
      }
      if (!backend || !identity.current) {
        setError("Sign in to take part in Community.");
        return false;
      }
      // A post or reply carries the writer's name; there is no placeholder.
      if ((action.type === "topic" || action.type === "reply") && !usableName(alias)) {
        setError(NAME_NEEDED[language]);
        return false;
      }
      // A new post or reply is checked by AI; the person agrees to that first.
      if ((action.type === "topic" || action.type === "reply") && !(await mayWrite(language))) {
        setError(WRITE_WORDS[language].declined);
        return false;
      }
      if (working.current) return false;
      const uid = identity.current,
        ticket = generation.current;
      working.current = true;
      setBusy(true);
      setError("");
      onSaving?.();
      try {
        const savedId = await saveCommunityAction(
          backend as unknown as CommunityClient,
          uid,
          action,
          alias,
        );
        const postId =
          action.type === "report"
            ? action.postId
            : (action.type === "topic" || action.type === "reply") &&
                typeof savedId === "string"
              ? savedId
              : null;
        if (automatic && postId && ticket === generation.current) {
          const check = backend.functions
            .invoke("community-moderate", { body: { postId } })
            .catch(() => undefined);
          if (action.type === "report") {
            // A report waits for its answer: the screen shows the outcome.
            await check;
          } else {
            // A new post or reply never waits for its safety check. It shows
            // as soon as it is saved, and the list refreshes once more when
            // the check has finished, in case it was held.
            void check.then(() => {
              if (ticket === generation.current && active.current)
                void reload(selectedTopic.current);
            });
          }
        }
        if (ticket !== generation.current || !active.current) return false;
        await reload(selectedTopic.current);
        return true;
      } catch (e) {
        if (active.current && ticket === generation.current)
          setError(communityError(e));
        return false;
      } finally {
        working.current = false;
        if (active.current) setBusy(false);
      }
    },
    [reload, language],
  );
  const screen = async (postId: string) => {
    if (!backend || !moderator || working.current)
      return "AI screening is not available.";
    working.current = true;
    setBusy(true);
    const ticket = generation.current;
    try {
      const result = await backend.functions.invoke("community-screen", {
        body: { postId },
      });
      if (ticket !== generation.current || !active.current) return "";
      if (result.error)
        return "AI screening could not finish. This post still needs human review.";
      await reload(selectedTopic.current);
      return result.data?.enabled
        ? "AI notes are ready. Read the post in context before deciding."
        : "AI screening is not enabled. This post still needs human review.";
    } catch {
      return "AI screening could not finish. This post still needs human review.";
    } finally {
      working.current = false;
      if (active.current) setBusy(false);
    }
  };
  const moderate = async (postId: string) => {
    if (!automatic) {
      setError(
        "Automatic moderation is not active. This post remains private.",
      );
      return;
    }
    if (!backend || !identity.current || working.current) return;
    working.current = true;
    setBusy(true);
    const ticket = generation.current;
    try {
      const result = await backend.functions.invoke("community-moderate", {
        body: { postId },
      });
      if (active.current && ticket === generation.current) {
        await reload(selectedTopic.current);
        if (result.error || result.data?.publication === "pending")
          setError(
            "This post is still private. The safety check is unavailable or it needs further review.",
          );
      }
    } catch {
      if (active.current && ticket === generation.current)
        setError("The check could not finish. This post remains private.");
    } finally {
      working.current = false;
      if (active.current) setBusy(false);
    }
  };
  return (
    <CommunityContext.Provider
      value={{
        state,
        demo,
        automatic,
        connected: !!backend,
        userId,
        moderator,
        busy,
        // Once the name has been added, its reminder goes without waiting
        // for the next attempt to post.
        error: usableName(profile.name) && isNameNeeded(error) ? "" : error,
        limits,
        reload,
        loadMore,
        hasMore: !!cursor,
        loadingMore,
        perform,
        screen,
        moderate,
      }}
    >
      {children}
    </CommunityContext.Provider>
  );
}
export function useCommunity() {
  const context = useContext(CommunityContext);
  if (!context) throw new Error("Community provider is missing");
  return context;
}
