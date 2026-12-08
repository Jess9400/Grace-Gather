import { useEffect, useState } from "react";
import { View } from "react-native";
import PreviewDialog from "./PreviewDialog";
import { Body, Button, Subheading } from "./quiet-ui";
import type { Language } from "../lib/content";
import { WRITE_WORDS, registerWriteAsk } from "../lib/community-write";

/**
 * The "Before you write" question as a dialog inside the page. Used on the
 * web, where the browser's own confirm box can be blocked (in-app browsers
 * often suppress it), which made sending fail without a word. iPhone keeps
 * the system alert.
 */
export default function WriteAskHost() {
  const [asking, setAsking] = useState<{ language: Language; answer: (agreed: boolean) => void } | null>(null);
  useEffect(() => {
    registerWriteAsk((language) => new Promise<boolean>((resolve) => setAsking({ language, answer: resolve })));
    return () => registerWriteAsk(null);
  }, []);
  const t = WRITE_WORDS[asking?.language ?? "en"] ?? WRITE_WORDS.en;
  const answer = (agreed: boolean) => {
    asking?.answer(agreed);
    setAsking(null);
  };
  return (
    <PreviewDialog visible={!!asking} onClose={() => answer(false)} closeLabel={t.later}>
      <View style={{ gap: 14 }}>
        <Subheading>{t.title}</Subheading>
        <Body>{t.body}</Body>
        <Body small>{t.without}</Body>
        <Button title={t.agree} onPress={() => answer(true)} />
        <Button secondary title={t.later} onPress={() => answer(false)} />
      </View>
    </PreviewDialog>
  );
}
