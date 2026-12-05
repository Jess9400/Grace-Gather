import { useState } from "react";
import { useCommunity } from "../lib/discussion-state";
import { label } from "../lib/labels";
import { signOutOfAccount } from "../lib/account-sign-out";
import { friendCopy } from "../lib/friends-copy";
import { router, type Href } from "expo-router";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "./quiet-ui";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { useApp } from "../lib/state";
import { jc } from "../lib/journal-copy";
import { copy } from "../lib/content";
import { communityCopy } from "../lib/community-copy";
import { q } from "../lib/quiet-copy";

type Icon = React.ComponentProps<typeof Ionicons>["name"];
export function AccountMenuRow({
  title,
  icon,
  route,
  detail,
  onNavigate,
}: {
  title: string;
  icon: Icon;
  route: Href;
  detail?: string;
  onNavigate?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        onNavigate?.();
        router.push(route);
      }}
      style={({ pressed }) => [s.row, pressed && s.pressed]}
    >
      <Ionicons name={icon} size={21} color={colors.ink} />
      <View style={s.copy}>
        <Text style={s.title}>{title}</Text>
        {detail ? <Text style={s.detail}>{detail}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
}

export default function AccountMenuContent({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const tr = useInterfaceCopy();
  const { profile } = useApp();
  const { userId } = useCommunity();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await signOutOfAccount();
      onNavigate?.();
    } catch {
      setSignOutError(
        {
          en: "Could not sign out. Please try again.",
          pt: "Não foi possível sair. Tente novamente.",
          es: "No se pudo cerrar la sesión. Inténtalo de nuevo.",
          ru: "Не удалось выйти. Попробуйте ещё раз.",
        }[profile.language],
      );
    } finally {
      setSigningOut(false);
    }
  }
  const tradition = profile.faithChoice;
  const detail =
    tradition === "catholic" ||
    tradition === "protestant" ||
    tradition === "orthodox"
      ? copy(profile.language, tradition)
      : undefined;
  return (
    <View>
      <AccountMenuRow
        title={tr("Profile")}
        icon="person-outline"
        route="/profile"
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={tr("My Journal")}
        icon="book-outline"
        route="/history"
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={q(profile.language, "library")}
        icon="library-outline"
        route="/library"
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={friendCopy(profile.language, "Friends & chats")}
        icon="people-outline"
        route={{ pathname: "/friends", params: { view: "friends" } }}
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={jc(profile.language, "pay")}
        icon="leaf-outline"
        route="/giving"
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={tr("My calendar")}
        icon="calendar-outline"
        route="/my-calendar"
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={communityCopy(profile.language, "myActivity")}
        icon="time-outline"
        route="/my-activity"
        onNavigate={onNavigate}
      />
      <AccountMenuRow
        title={tr("Prayer requests")}
        icon="heart-outline"
        route="/prayers"
        onNavigate={onNavigate}
      />
      <View style={s.divider} />
      <AccountMenuRow
        title={tr("Church preferences")}
        detail={detail}
        icon="options-outline"
        route="/practices"
        onNavigate={onNavigate}
      />
      {userId && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: signingOut, busy: signingOut }}
          disabled={signingOut}
          onPress={() => void signOut()}
          style={({ pressed }) => [s.row, pressed && s.pressed]}
        >
          <Ionicons name="log-out-outline" size={21} color={colors.muted} />
          <Text style={s.title}>
            {label(profile.language, "signOut")}
            {signingOut ? "…" : ""}
          </Text>
        </Pressable>
      )}
      {!!signOutError && (
        <Text accessibilityRole="alert" style={s.detail}>
          {signOutError}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
  },
  pressed: { backgroundColor: "#F4EBDA14" },
  copy: { flex: 1, gap: 3 },
  title: { color: colors.ink, fontSize: 16, lineHeight: 22 },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  divider: {
    height: 1,
    backgroundColor: colors.line,
    marginHorizontal: 12,
    marginVertical: 8,
  },
});
