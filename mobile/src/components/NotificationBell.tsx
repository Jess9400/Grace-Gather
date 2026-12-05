import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useUnreadCounts } from "../lib/notification-counts";
import { usePrayerUnread } from "../lib/prayers";
import { friendCopy } from "../lib/friends-copy";
import { useApp } from "../lib/state";
import { useInterfaceCopy } from "../lib/use-interface-copy";

/** Navigation to general notifications and unread conversations. */
export default function NotificationBell({ onPress, onPeoplePress, elevated = false }: {
  onPress?: () => void;
  onPeoplePress?: (open: () => void) => void;
  elevated?: boolean;
}) {
  const tr = useInterfaceCopy();
  const { profile } = useApp();
  const unread = usePrayerUnread();
  const counts = useUnreadCounts();
  const peopleUnread = counts ? counts.messages + counts.people.group + counts.people.comments + counts.friendRequests : 0;
  function openPeople() {
    const view = counts?.messages ? "friendChats" : counts?.people.group ? "groups"
      : counts?.people.comments ? "discussions" : undefined;
    router.navigate({
      pathname: "/friends",
      params: view ? { view } : counts?.friendRequests ? { view: "friends", requests: "1" } : {},
    });
  }
  function badge(count: number) {
    return count > 0 && <View pointerEvents="none" style={styles.badge}>
      <Text style={styles.count}>{count > 99 ? "99+" : count}</Text>
    </View>;
  }
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("Notifications")}
        accessibilityValue={{ text: String(unread) }}
        onPress={onPress ?? (() => router.push("/notifications"))}
        style={({ pressed }) => [styles.control, elevated && styles.elevated, pressed && styles.pressed]}>
        <Ionicons name="notifications-outline" size={23} color="#F4EBDA" />
        {badge(unread)}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={friendCopy(profile.language, "Your people")}
        accessibilityValue={{ text: String(peopleUnread) }}
        onPress={() => onPeoplePress ? onPeoplePress(openPeople) : openPeople()}
        style={({ pressed }) => [styles.control, elevated && styles.elevated, pressed && styles.pressed]}>
        <Ionicons name="people-outline" size={23} color="#F4EBDA" />
        {badge(peopleUnread)}
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", flexShrink: 0 },
  control: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  elevated: { backgroundColor: "rgba(27,22,18,0.35)" },
  pressed: { opacity: 0.7 },
  badge: { position: "absolute", right: 0, top: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: "#F1E4CB", alignItems: "center", justifyContent: "center" },
  count: { color: "#1B1612", fontSize: 10, fontWeight: "700" },
});
