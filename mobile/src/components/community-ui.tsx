import MemberAvatar from "./MemberAvatar";
import React, { createContext, useCallback, useContext, useEffect, useRef } from "react";
import {
  ScrollView,
  KeyboardAvoidingView,
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Linking,
  ActivityIndicator,
  TextInputProps,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useApp } from "../lib/state";
import { label } from "../lib/labels";
import { useKeyboardReveal } from "../lib/keyboard-reveal";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { colors } from "./quiet-ui";
import ChurchStrip, { useRoomStrip } from "./ChurchStrip";
import type { RoomPlace } from "../lib/church-room";
import { FormField } from "./FormField";
import BrandMark from "./BrandMark";
import ScreenNav from "./ScreenNav";
export { colors };
const CardSurface = createContext(false);
type SurfacePalette = {
  background: string;
  surface: string;
  field: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
};
const SurfaceContext = createContext<SurfacePalette | null>(null);
export function SurfaceTheme({
  palette,
  children,
}: {
  palette: SurfacePalette | null;
  children: React.ReactNode;
}) {
  return (
    <SurfaceContext.Provider value={palette}>
      {children}
    </SurfaceContext.Provider>
  );
}
export function useSurfaceColors() {
  const card = useContext(CardSurface);
  const theme = useContext(SurfaceContext);
  return (
    theme || {
      ink: card ? colors.cardInk : colors.ink,
      muted: card ? colors.cardMuted : colors.muted,
      line: card ? colors.cardLine : colors.line,
    }
  );
}
export function Screen({
  children,
  back = false,
  quiet = false,
  keyboardAware = false,
  headerAction,
  scrollRef,
  place,
  background,
  home = false,
  dirty = false,
  onNearEnd,
}: {
  children: React.ReactNode;
  back?: boolean;
  quiet?: boolean;
  keyboardAware?: boolean;
  headerAction?: React.ReactNode;
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  // Makes the screen one of the church's rooms, with its strip on top.
  place?: RoomPlace;
  /** Optional full-screen room artwork, behind the content and controls. */
  background?: React.ReactNode;
  home?: boolean;
  dirty?: boolean;
  onNearEnd?: () => void;
}) {
  const { profile } = useApp();
  const insets = useSafeAreaInsets();
  const theme = useContext(SurfaceContext);
  const ownScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scroll = scrollRef ?? ownScroll;
  const trackKeyboard = useKeyboardReveal(scroll);
  const focused = useIsFocused();
  const metrics = useRef({ height: 0, viewport: 0, offset: 0 });
  const checkEnd = useCallback(() => {
    const { height, viewport, offset } = metrics.current;
    if (onNearEnd && focused && viewport > 0 && height > 0 && height - viewport - offset < 240)
      onNearEnd();
  }, [focused, onNearEnd]);
  // Also check once loading settles, including when a page fits on screen.
  useEffect(() => {
    if (!onNearEnd) return;
    const frame = requestAnimationFrame(checkEnd);
    return () => cancelAnimationFrame(frame);
  }, [checkEnd, onNearEnd]);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    trackKeyboard(event);
    metrics.current.offset = Math.max(0, event.nativeEvent.contentOffset.y);
    checkEnd();
  };
  const strip = useRoomStrip(place ?? "gather") && !!place && !quiet;
  const wrapRoom = (content: React.ReactNode) =>
    strip ? <View style={[s.page, s.roomPage]}>{content}</View> : content;
  return (
    <SafeAreaView
      style={[s.safe, theme && { backgroundColor: theme.background }]}
      edges={strip ? ["left", "right"] : ["top", "left", "right"]}
    >
      {background}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        enabled={keyboardAware && Platform.OS === "android"}
        behavior="height"
      >
        {back && <View style={strip ? { paddingTop: insets.top } : undefined}><ScreenNav home={home} dirty={dirty} /></View>}
        <ScrollView
          ref={scroll}
          // On iPhone, typing scrolls the page so the field and the button
          // under it stay above the keyboard.
          automaticallyAdjustKeyboardInsets
          onScroll={onScroll}
          onLayout={(event) => {
            metrics.current.viewport = event.nativeEvent.layout.height;
            checkEnd();
          }}
          onContentSizeChange={(_width, height) => {
            metrics.current.height = height;
            checkEnd();
          }}
          scrollEventThrottle={32}
          keyboardDismissMode={keyboardAware ? "interactive" : "none"}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={strip ? undefined : s.page}
        >
          {strip && place && (
            <ChurchStrip place={place} back={false} action={headerAction} hideControls={back} />
          )}
          {wrapRoom(
            <>
              {!quiet && !strip && !back && (
                <View style={s.brand}>
                  <BrandMark />
                  <Text style={s.brandText}>GRACE & GATHER</Text>
                  <View style={{ marginLeft: "auto" }}>{headerAction}</View>
                  <Pressable
                    accessibilityLabel={label(
                      profile.language,
                      "accountSettings",
                    )}
                    accessibilityRole="button"
                    onPress={() => router.push("/account")}
                    style={{
                      minHeight: 44,
                      minWidth: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <MemberAvatar />
                  </Pressable>
                </View>
              )}
              {children}
              <View style={{ height: 26 }} />
            </>,
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Heading({ children }: { children: React.ReactNode }) {
  const surface = useSurfaceColors();
  return (
    <Text
      accessibilityRole="header"
      style={[s.heading, { color: surface.ink }]}
    >
      {children}
    </Text>
  );
}
export function Subheading({ children }: { children: React.ReactNode }) {
  const surface = useSurfaceColors();
  return (
    <Text
      accessibilityRole="header"
      style={[s.subheading, { color: surface.ink }]}
    >
      {children}
    </Text>
  );
}
export function Body({
  children,
  small = false,
}: {
  children: React.ReactNode;
  small?: boolean;
}) {
  const surface = useSurfaceColors();
  return (
    <Text
      selectable
      style={[
        small ? s.small : s.body,
        { color: small ? surface.muted : surface.ink },
      ]}
    >
      {children}
    </Text>
  );
}
export function Card({
  children,
  tint = false,
}: {
  children: React.ReactNode;
  tint?: boolean;
}) {
  const theme = useContext(SurfaceContext);
  return (
    <CardSurface.Provider value={true}>
      <View
        style={[
          s.card,
          tint && s.accentCard,
          theme && {
            backgroundColor: theme.surface,
            borderColor: theme.line,
            borderRadius: 16,
          },
        ]}
      >
        {children}
      </View>
    </CardSurface.Provider>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}) {
  const surface = useSurfaceColors();
  const theme = useContext(SurfaceContext);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        theme && { backgroundColor: theme.accent },
        secondary && [s.secondary, { borderColor: surface.line }],
        { opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      {loading && <ActivityIndicator size="small" color={secondary ? surface.ink : theme?.accentInk ?? colors.white} style={{ marginBottom: 6 }} />}
      <Text
        style={[
          s.buttonText,
          theme && { color: theme.accentInk },
          secondary && { color: surface.ink },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Chip({
  title,
  selected = false,
  onPress,
}: {
  title: string;
  selected?: boolean;
  onPress: () => void;
}) {
  const surface = useSurfaceColors();
  const theme = useContext(SurfaceContext);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        s.chip,
        { borderColor: surface.line },
        selected && {
          backgroundColor: theme?.accent ?? colors.green,
          borderColor: theme?.accent ?? colors.green,
        },
      ]}
    >
      <Text
        style={[
          s.chipText,
          {
            color: selected ? (theme?.accentInk ?? colors.white) : surface.ink,
          },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Row({ children }: { children: React.ReactNode }) {
  return <View style={s.row}>{children}</View>;
}
export function Field({
  label,
  hideLabel = false,
  ...props
}: TextInputProps & { label: string; hideLabel?: boolean }) {
  const surface = useSurfaceColors();
  const theme = useContext(SurfaceContext);
  return <FormField label={label} hideLabel={hideLabel} {...props} palette={{ ink: surface.ink, muted: theme?.muted ?? colors.cardMuted, field: theme?.field ?? colors.white, line: theme?.line ?? colors.cardLine, focus: theme?.accent ?? colors.gold }} />;
}
export function External({ title, url }: { title: string; url: string }) {
  return (
    <Button
      secondary
      title={title + " ↗"}
      onPress={() => {
        if (/^https:\/\//.test(url) || url.startsWith("mailto:"))
          void Linking.openURL(url);
      }}
    />
  );
}
// Code-made messages are English keys; show them translated when possible.
export function Notice({ text }: { text: string }) {
  const theme = useContext(SurfaceContext);
  const tr = useInterfaceCopy();
  return text ? (
    <CardSurface.Provider value={true}>
      <View
        accessibilityLiveRegion="polite"
        style={[
          s.notice,
          theme && {
            backgroundColor: theme.field,
            borderColor: theme.line,
            borderWidth: 1,
          },
        ]}
      >
        <Body small>{tr(text)}</Body>
      </View>
    </CardSurface.Provider>
  ) : null;
}
export function Busy() {
  return <ActivityIndicator style={{ padding: 25 }} color={colors.green} />;
}
export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  page: {
    padding: 22,
    gap: 16,
    maxWidth: 620,
    width: "100%",
    alignSelf: "center",
  },
  roomPage: { marginTop: -18, paddingTop: 0 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  brandText: {
    letterSpacing: 2.1,
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  heading: {
    fontFamily: Platform.OS === "android" ? "serif" : "Georgia",
    fontSize: 35,
    lineHeight: 41,
    color: colors.ink,
    letterSpacing: -0.8,
  },
  subheading: {
    fontFamily: Platform.OS === "android" ? "serif" : "Georgia",
    fontSize: 24,
    lineHeight: 30,
    color: colors.ink,
  },
  body: { fontSize: 16, lineHeight: 25, color: colors.ink },
  small: { fontSize: 13, lineHeight: 20, color: colors.muted },
  card: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 22,
    padding: 21,
    gap: 14,
  },
  accentCard: { borderColor: colors.gold },
  button: {
    minHeight: 49,
    borderRadius: 25,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.green,
  },
  secondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.line,
  },
  buttonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 30,
    minHeight: 43,
    paddingHorizontal: 15,
    paddingVertical: 11,
    justifyContent: "center",
  },
  chipText: { fontSize: 13, color: colors.ink },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  field: {
    borderWidth: 1,
    borderColor: colors.cardLine,
    borderRadius: 14,
    padding: 15,
    fontSize: 16,
    color: colors.cardInk,
    backgroundColor: colors.white,
    minHeight: 50,
  },
  fieldLabel: { fontSize: 13, fontWeight: "600", color: colors.ink },
  notice: { padding: 14, borderRadius: 14, backgroundColor: colors.pale },
});
