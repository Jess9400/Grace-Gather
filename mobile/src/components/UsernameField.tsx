import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Field, colors } from "./quiet-ui";
import { friendUsername } from "../lib/friends";
import { cleanUsername, usernameShapeOk } from "../lib/username";

export type UsernameStatus =
  | "empty"
  | "mine"
  | "invalid"
  | "checking"
  | "free"
  | "taken"
  | "reserved"
  | "error";
const usernameReasons: Record<string, UsernameStatus> = {
  username_taken: "taken",
  username_reserved: "reserved",
};
// Asks the server, a moment after typing stops, whether a username is free.
export function useUsernameCheck(
  value: string,
  mine: string | null,
  enabled: boolean,
) {
  const [result, setResult] = useState<{
    value: string;
    status: UsernameStatus;
    suggestions: string[];
  } | null>(null);
  const shapeOk = usernameShapeOk(value);
  useEffect(() => {
    if (!enabled || !shapeOk || value === mine) return;
    let live = true;
    const timer = setTimeout(() => {
      friendUsername("check", { username: value })
        .then((r) => {
          if (!live) return;
          setResult({
            value,
            status: r.available
              ? "free"
              : (usernameReasons[r.reason ?? ""] ?? "invalid"),
            suggestions: r.suggestions ?? [],
          });
        })
        .catch(() => {
          if (live) setResult({ value, status: "error", suggestions: [] });
        });
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value, mine, shapeOk, enabled]);
  const status: UsernameStatus = !value
    ? "empty"
    : value === mine
      ? "mine"
      : !shapeOk
        ? "invalid"
        : result?.value === value
          ? result.status
          : "checking";
  return {
    status,
    suggestions: result?.value === value ? result.suggestions : [],
    ok: status === "free" || status === "mine",
  };
}

// The username box: "@" in front, what is wrong or free underneath, and a few
// free alternatives to tap when the one typed is taken.
export function UsernameField({
  c,
  value,
  status,
  suggestions,
  onChange,
}: {
  c: (key: string) => string;
  value: string;
  status: UsernameStatus;
  suggestions: string[];
  onChange: (value: string) => void;
}) {
  const message =
    status === "free"
      ? c("@{username} is free.").replace("{username}", value)
      : status === "mine"
        ? c("This is your username.")
        : status === "checking"
          ? c("Checking…")
          : status === "taken"
            ? c("That username is taken.")
            : status === "reserved"
              ? c("That username isn't available.")
              : status === "error"
                ? c("Could not check this username. Please try again.")
                : c(
                    "At least 3 letters or numbers, starting with a letter. You can also use _ and .",
                  );
  return (
    <View style={{ gap: 4 }}>
      <Field
        label={c("Username")}
        value={`@${value}`}
        onChangeText={(text) => onChange(cleanUsername(text))}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={21}
      />
      <Text
        accessibilityLiveRegion="polite"
        style={[
          s.handleStatus,
          (status === "free" || status === "mine") && { color: colors.goldInk },
        ]}
      >
        {(status === "free" || status === "mine") && "✓ "}
        {message}
      </Text>
      {suggestions.length > 0 && (
        <View style={s.handleSuggestions}>
          <Text style={s.handleStatus}>{c("Free:")}</Text>
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              onPress={() => onChange(suggestion)}
              style={({ pressed }) => [
                s.handleChip,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={s.handleChipText}>@{suggestion}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  handleStatus: { fontSize: 14, lineHeight: 20, color: colors.muted },
  handleSuggestions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  handleChip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  handleChipText: { fontSize: 14, color: colors.ink },
});
