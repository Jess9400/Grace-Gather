import type { ReactNode } from "react";
import { View } from "react-native";
import { communityCopy } from "../lib/community-copy";
import { copy } from "../lib/content";
import { useApp } from "../lib/state";
import { TextAction } from "./CommunityControls";

export default function PostActions({
  liked, likes, saved, disabled, comment, onLike, onShare, onSave,
}: {
  liked?: boolean;
  likes?: number;
  saved?: boolean;
  disabled?: boolean;
  comment?: ReactNode;
  onLike: () => void;
  onShare: () => void;
  onSave: () => void;
}) {
  const { profile } = useApp();
  const language = profile.language;
  return (
    <View style={{ flexDirection: "row", gap: 4, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
      <TextAction
        icon={liked ? "heart" : "heart-outline"}
        selected={liked}
        title={`${copy(language, "like")}${likes ? ` ${likes}` : ""}`}
        disabled={disabled}
        onPress={onLike}
      />
      {comment}
      <TextAction icon="share-outline" title={copy(language, "share")} iconOnly onPress={onShare} />
      <TextAction
        icon={saved ? "bookmark" : "bookmark-outline"}
        selected={saved}
        title={communityCopy(language, saved ? "saved" : "save")}
        iconOnly
        disabled={disabled}
        onPress={onSave}
      />
    </View>
  );
}
