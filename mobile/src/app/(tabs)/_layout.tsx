import { Redirect, Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../../lib/state";
import { copy } from "../../lib/content";
import { q } from "../../lib/quiet-copy";
import { colors } from "../../components/quiet-ui";
import { churchCopy } from "../../lib/church-copy";
import { isProtestant } from "../../lib/church-calendar";
import { walkFromHome, type RoomPlace } from "../../lib/church-room";
import { PlatformPressable } from "expo-router/react-navigation";
import { Text, View, useWindowDimensions } from "react-native";
import { useIntroPending } from "../../lib/intro-seen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
// From Home, these tabs walk to their place in the church before opening.
const TAB_PLACE: Partial<Record<string, RoomPlace>> = {
  bible: "bible",
  gatherings: "gather",
  explore: "window",
  confession: "confession",
};
export default function TabsLayout() {
  const { profile } = useApp();
  const palette = colors;
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const labelLines = fontScale >= 1.4 ? 3 : 2;
  const tabHeight = 40 + 12 * labelLines * fontScale + insets.bottom;
  // The first time into the church (after onboarding) begins with the walk
  // to its door. Nothing of the church is shown before it.
  const introPending = useIntroPending();
  if (introPending === null)
    return <View style={{ flex: 1, backgroundColor: palette.paper }} />;
  if (introPending) return <Redirect href="/intro" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Keep the same icon-over-label layout on phones, tablets and web.
        tabBarLabelPosition: "below-icon",
        // One dark espresso tab bar across the church and its rooms, so moving
        // between them never flips the chrome.
        tabBarActiveTintColor: "#FFF8E9",
        tabBarInactiveTintColor: "#CFC3B1",
        tabBarStyle: {
          backgroundColor: palette.night,
          borderTopColor: "#FFFFFF14",
          height: tabHeight,
          paddingBottom: Math.max(insets.bottom, 4),
        },
        tabBarLabelStyle: { fontSize: 11 },
        sceneStyle: { backgroundColor: palette.paper },
      }}
    >
      {(
        [
          ["index", churchCopy(profile.language, "home"), "home-outline"],
          ["explore", copy(profile.language, "explore"), "compass-outline"],
          ["bible", q(profile.language, "bibleTab"), "book-outline"],
          [
            "confession",
            isProtestant(profile)
              ? churchCopy(profile.language, "unburden")
              : copy(profile.language, "confession"),
            "heart-outline",
          ],
          [
            "gatherings",
            churchCopy(profile.language, "gather"),
            "calendar-outline",
          ],
        ] as const
      ).map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarAccessibilityLabel: title,
            tabBarLabel: ({ color }) => <Text numberOfLines={labelLines}
              style={{ color, fontSize: 10.5, lineHeight: 12, textAlign: "center", width: "100%" }}>{title}</Text>,
            // Walk to the tab's place in the church first when leaving Home.
            ...(TAB_PLACE[name] && {
              tabBarButton: (props) => (
                <PlatformPressable
                  {...props}
                  onPress={(e) => {
                    const press = () => props.onPress?.(e);
                    if (!walkFromHome(TAB_PLACE[name]!, press)) press();
                  }}
                />
              ),
            }),
            ...(name === "index"
              ? {
                  tabBarStyle: {
                    position: "absolute" as const,
                    backgroundColor: "rgba(33,27,22,0.82)",
                    borderTopColor: "#FFFFFF20",
                    height: tabHeight,
                    paddingBottom: Math.max(insets.bottom, 4),
                  },
                  tabBarActiveTintColor: "#FFF8E9",
                  tabBarInactiveTintColor: "#D7CBB9",
                }
              : {}),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
      {/* The journal opens from Home and from Your space; learning and More
          stay reachable from their own links. */}
      {["diary", "learn", "more"].map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            tabBarButton: () => null,
            tabBarItemStyle: { display: "none" },
          }}
        />
      ))}
    </Tabs>
  );
}
