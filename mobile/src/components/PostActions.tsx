import { useState, type ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { communityCopy } from "../lib/community-copy";
import { copy } from "../lib/content";
import { useApp } from "../lib/state";
import { TextAction } from "./CommunityControls";

export default function PostActions({
  liked,
  likes,
  saved,
  disabled,
  comment,
  discussion,
  onLike,
  onShare,
  onSave,
}: {
  liked?: boolean;
  likes?: number;
  saved?: boolean;
  disabled?: boolean;
  comment?: ReactNode;
  discussion?: { count: number; onPress: () => void };
  onLike: () => void;
  onShare: () => void;
  onSave: () => void;
}) {
  const { profile } = useApp();
  const language = profile.language;
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth - 44);
  const likeTitle = `${copy(language, "like")}${likes ? ` ${likes}` : ""}`;
  const like = (
    <TextAction
      icon={liked ? "heart" : "heart-outline"}
      selected={liked}
      title={likeTitle}
      shortLabel={
        discussion
          ? actionLabel(likeTitle, likes ?? 0, (width - 88) * 0.34, fontScale)
          : undefined
      }
      disabled={disabled}
      onPress={onLike}
    />
  );
  const comments = communityCopy(language, "commentsHeading");
  const commentTitle = `${comments} (${discussion?.count ?? 0})`;
  // Keep the same format across cards, reserving space for three digits.
  const showComments =
    (width - 88) * 0.66 - 37 >= (comments.length + 6) * 7.5 * fontScale;
  return (
    <View
      onLayout={
        discussion
          ? (event) => setWidth(event.nativeEvent.layout.width)
          : undefined
      }
      style={{
        flexDirection: "row",
        gap: discussion ? 0 : 4,
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: discussion ? "nowrap" : "wrap",
      }}
    >
      {discussion ? (
        <>
          <View style={{ flex: 34, minWidth: 44 }}>{like}</View>
          <View style={{ flex: 66, minWidth: 44 }}>
            <TextAction
              icon="chatbubble-outline"
              title={commentTitle}
              shortLabel={
                showComments ? commentTitle : String(discussion.count)
              }
              onPress={discussion.onPress}
            />
          </View>
        </>
      ) : (
        <>
          {like}
          {comment}
        </>
      )}
      <View>
        <TextAction
          icon="share-outline"
          title={copy(language, "share")}
          iconOnly
          onPress={onShare}
        />
      </View>
      <View>
        <TextAction
          icon={saved ? "bookmark" : "bookmark-outline"}
          selected={saved}
          title={communityCopy(language, saved ? "saved" : "save")}
          iconOnly
          disabled={disabled}
          onPress={onSave}
        />
      </View>
    </View>
  );
}

// Reserve the icon, gap and horizontal padding. Keep full labels for assistive
// technology even when a narrow screen or larger type calls for counts only.
function actionLabel(
  title: string,
  count: number,
  width: number,
  fontScale: number,
) {
  const available = (width - 37) / fontScale;
  if (available >= title.length * 8) return title;
  return String(count);
}
