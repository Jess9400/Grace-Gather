import { useCallback, useState } from "react";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { router, useFocusEffect } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Button,
  Busy,
  Notice,
} from "../components/quiet-ui";
import GatheringCalendar from "../components/GatheringCalendar";
import GatheringSessionCard from "../components/GatheringSessionCard";
import { TextAction } from "../components/CommunityControls";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { backend } from "../lib/backend";
import { gathering, Gathering } from "../lib/gatherings";
import { useClock } from "../lib/use-clock";
import { isPersonalSession, nextSessionPerSeries } from "../lib/gathering-list";
export default function MyCalendar() {
  const tr = useInterfaceCopy(),
    now = useClock();
  const [items, setItems] = useState<Gathering[]>([]);
  const [loading, setLoading] = useState(true),
    [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState(false),
    [selected, setSelected] = useState("");
  const [retry, setRetry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true,
        generation = retry;
      async function load() {
        const request = ++generation;
        setItems([]);
        setLoading(true);
        setError(false);
        try {
          const result = await backend?.auth.getUser();
          if (!active || request !== generation) return;
          if (result?.error && !isAuthSessionMissingError(result.error)) throw result.error;
          const user = result?.data.user;
          setSignedIn(!!user);
          if (!user) return;
          const rows: Gathering[] = await gathering("list");
          if (active && request === generation) setItems(rows);
        } catch {
          if (active && request === generation) setError(true);
        } finally {
          if (active && request === generation) setLoading(false);
        }
      }
      void load();
      // Defer reads until the auth callback has released its session lock.
      const subscription = backend?.auth.onAuthStateChange(() => {
        setItems([]);
        setTimeout(() => {
          if (active) void load();
        }, 0);
      });
      return () => {
        active = false;
        subscription?.data.subscription.unsubscribe();
      };
    }, [retry]),
  );
  const upcoming = items
    .filter((g) => isPersonalSession(g, now))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const key = (date: Date) =>
    `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const visible = nextSessionPerSeries(
    upcoming.filter((g) => !selected || key(new Date(g.starts_at)) === selected),
  );
  return (
    <Screen back home>
      <Heading>{tr("My calendar")}</Heading>
      <Body small>
        {tr("Gatherings you’ve reserved or are hosting, in your local time.")}
      </Body>
      {loading ? (
        <Busy />
      ) : error ? (
        <>
          <Notice text={tr("Could not load your calendar.")} />
          <Button title={tr("Retry")} onPress={() => setRetry((x) => x + 1)} />
        </>
      ) : !signedIn ? (
        <>
          <Body>{tr("Sign in to see your calendar.")}</Body>
          <Button
            title={tr("Sign in")}
            onPress={() => router.push("/sign-in")}
          />
        </>
      ) : (
        <>
          <GatheringCalendar
            gatherings={upcoming}
            selected={selected}
            onSelect={setSelected}
            onOpen={(id) =>
              router.push({ pathname: "/gathering/[id]", params: { id } })
            }
          />
          {!!selected && (
            <TextAction
              icon="close-outline"
              title={tr("Clear date")}
              onPress={() => setSelected("")}
            />
          )}
          {!visible.length && (
            <Body>
              {tr(
                selected
                  ? "No gatherings on this date."
                  : "No upcoming gatherings yet.",
              )}
            </Body>
          )}
          {visible.map((g) => (
            <GatheringSessionCard
              key={g.id}
              session={g}
              now={now}
              onPress={() => router.push({ pathname: "/gathering/[id]", params: { id: g.id } })}
            />
          ))}
          <Button
            compact
            icon="calendar-outline"
            title={tr("Browse gatherings")}
            onPress={() => router.push("/gatherings")}
          />
        </>
      )}
    </Screen>
  );
}
