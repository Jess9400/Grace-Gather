import { useEffect, useState } from "react";
import { Text } from "react-native";
import type { Language } from "../lib/content";
import { journalResetDelay } from "../lib/journal-allowance";
import copy from "../lib/journal-allowance-copy.json";
import { colors } from "./quiet-ui";

/** A saved message remains retryable; this describes only the reply allowance. */
export default function JournalResetNotice({
  resetsAt,
  language,
}: {
  resetsAt: string;
  language: Language;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const delay = journalResetDelay(resetsAt, now);
  if (delay === null) return null;
  return (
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
  );
}
