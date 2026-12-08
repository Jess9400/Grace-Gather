import { useEffect, useState } from "react";
import { router } from "expo-router";
import PublicDiscussions from "../components/PublicDiscussions";
import { Body, Field, Heading } from "../components/community-ui";
import { TextAction } from "../components/CommunityControls";
import { useApp } from "../lib/state";
import { friendCopy } from "../lib/friends-copy";
import { useInterfaceCopy } from "../lib/use-interface-copy";

// Every discussion, opened from Gather ("All ›"). The same list as Discover →
// Discussions, as its own page with a way back. The ones you started or
// joined are one tap away on "My discussions".
export default function AllDiscussions() {
  const { profile } = useApp();
  const tr = useInterfaceCopy();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const label = {
    en: "Search discussions",
    pt: "Buscar discussões",
    es: "Buscar conversaciones",
    ru: "Поиск обсуждений",
  }[profile.language];
  return (
    <PublicDiscussions
      back
      query={query}
      header={
        <>
          <Heading>{friendCopy(profile.language, "Discussions")}</Heading>
          <Body>{friendCopy(profile.language, "Talk together about a verse or anything on your heart.")}</Body>
          <TextAction title={`${tr("My discussions")} ›`} onPress={() => router.push("/discussions")} />
          <Field label={label} hideLabel placeholder={label} value={search} onChangeText={setSearch} />
        </>
      }
    />
  );
}
