import { useState } from "react";
import { Platform, Share, Text, View } from "react-native";
import { friendShareContent } from "../lib/friend-share";
import { discussionLink } from "../lib/discussion-link";
import type { useDiscussionInteractions } from "../lib/discussion-interactions";
import type { Topic } from "../lib/discussion-model";
import { useApp } from "../lib/state";
import { friendCopy } from "../lib/friends-copy";
import { Body, colors } from "./quiet-ui";
import PostActions from "./PostActions";

export default function DiscussionPostActions({ topic, interactions, discussion, translatedTitle }: {
  topic: Pick<Topic, "id" | "title">;
  interactions: ReturnType<typeof useDiscussionInteractions>;
  discussion?: { count: number; onPress: () => void };
  translatedTitle?: string;
}) {
  const { profile } = useApp();
  const [shareStatus, setShareStatus] = useState<"copied" | "show" | null>(null);
  const state = interactions.state[topic.id];
  const url = discussionLink(topic.id, profile.language);
  const title = translatedTitle || topic.title;

  async function share() {
    if (Platform.OS === "web") {
      try {
        if (typeof navigator.share === "function") {
          await navigator.share({ title, url });
          setShareStatus(null);
          return;
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
      try {
        await navigator.clipboard.writeText(url);
        setShareStatus("copied");
      } catch {
        setShareStatus("show");
      }
      return;
    }
    try {
      await Share.share(friendShareContent(Platform.OS, title, url));
    } catch {
      setShareStatus("show");
    }
  }

  return (
    <View style={{ gap: 4 }}>
      <PostActions
        liked={state?.liked}
        likes={state?.likes}
        saved={state?.saved}
        disabled={!state || interactions.pending.includes(topic.id)}
        discussion={discussion}
        onLike={() => void interactions.toggle(topic.id, "like")}
        onSave={() => void interactions.toggle(topic.id, "save")}
        onShare={() => void share()}
      />
      {shareStatus === "copied" && (
        <View accessibilityLiveRegion="polite"><Body small>{friendCopy(profile.language, "Discussion link copied.")}</Body></View>
      )}
      {shareStatus === "show" && (
        <View accessibilityLiveRegion="polite">
          <Body small>{friendCopy(profile.language, "Copy this discussion link.")}</Body>
          <Text selectable style={{ color: colors.goldInk }}>{url}</Text>
        </View>
      )}
    </View>
  );
}
