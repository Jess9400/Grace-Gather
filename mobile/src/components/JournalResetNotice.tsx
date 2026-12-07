import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { Language } from "../lib/content";
import { journalResetDelay } from "../lib/journal-allowance";
import { showUpgrade } from "../lib/membership";
import copy from "../lib/journal-allowance-copy.json";
import membershipCopy from "../lib/membership-copy.json";
import { TextAction } from "./CommunityControls";
import { colors } from "./quiet-ui";

/** A saved message remains retryable; this describes only the reply allowance. */
export default function JournalResetNotice({
  resetsAt,
  language,
  offerUpgrade,
}: {
  resetsAt: string;
  language: Language;
  offerUpgrade: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const delay = journalResetDelay(resetsAt, now);
  if (delay === null) return null;
  return (
    <View style={{ gap: 4, alignItems: "flex-start" }}>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 19 }}>
        {copy[language].replyCountdown
          .replace("{time}", delay)
          .replace(
            "{date}",
            new Date(resetsAt).toLocaleString(language, {
              dateStyle: "medium",
              timeStyle: "short",
            }),
          )}
      </Text>
      {offerUpgrade && delay !== "00:00" && (
        <TextAction
          title={membershipCopy[language].continue}
          onPress={() => showUpgrade("journal_followup_limit")}
        />
      )}
    </View>
  );
}
