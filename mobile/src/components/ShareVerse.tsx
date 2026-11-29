import { useRef, useState, type ComponentRef } from "react";
import {
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, colors, serif } from "./quiet-ui";
import BrandMark from "./BrandMark";
import { canShareImage, shareCardImage } from "../lib/share-image";
import { track } from "../lib/analytics";
import type { Language } from "../lib/content";

// "Share this verse": a Candlelight card with the verse, its reference and
// edition, and the app's name. Nothing the person wrote is ever on it. The
// card is shown first, so people see exactly what they share.
const words: Record<Language, { share: string; send: string; close: string; eyebrow: string; tagline: string }> = {
  en: { share: "Share this verse", send: "Share", close: "Close", eyebrow: "A WORD FOR TODAY", tagline: "A church away from church" },
  pt: { share: "Compartilhar este versículo", send: "Compartilhar", close: "Fechar", eyebrow: "UMA PALAVRA PARA HOJE", tagline: "Uma igreja longe da igreja" },
  es: { share: "Compartir este versículo", send: "Compartir", close: "Cerrar", eyebrow: "UNA PALABRA PARA HOY", tagline: "Una iglesia lejos de la iglesia" },
  ru: { share: "Поделиться стихом", send: "Поделиться", close: "Закрыть", eyebrow: "СЛОВО НА СЕГОДНЯ", tagline: "Церковь вдали от церкви" },
};
// Bíblia Livre is CC BY 4.0: its credit travels with its text.
const credit = (edition: string) =>
  /Bíblia Livre/i.test(edition)
    ? "Bíblia Livre (BLIVRE) © Diego Santos, Mario Sérgio, Marco Teles · CC BY 4.0"
    : "";

export type ShareableVerse = { text: string; reference: string; editionName: string };
export default function ShareVerse({ verse, language }: { verse: ShareableVerse; language: Language }) {
  const w = words[language] ?? words.en;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = useRef<ComponentRef<typeof View>>(null);
  const { width, height } = useWindowDimensions();
  // The card is 360×450, shown as large as the screen allows.
  const scale = Math.min(1, (width - 40) / 360, (height - 220) / 450);
  const text = verse.text.trim().replace(/^[“"]|[”"’]$/g, "");
  const shareText = `“${text}”\n${verse.reference} · ${verse.editionName}\n\nGrace & Gather · https://www.graceandgather.online`;
  async function send() {
    setBusy(true);
    try {
      if (canShareImage) await shareCardImage(card, w.share);
      else await Share.share({ message: shareText });
      track("verse_shared", { image: canShareImage });
    } catch {
      // Closing the share sheet without sharing is not an error.
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={s.open}
        hitSlop={6}
      >
        <Ionicons name="share-outline" size={16} color={colors.goldInk} />
        <Text style={s.openText}>{w.share}</Text>
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={s.scrim}>
          <View style={{ width: 360 * scale, height: 450 * scale }}>
            <View style={{ transform: [{ scale }], transformOrigin: "top left", width: 360, height: 450 }}>
              <View ref={card} collapsable={false} style={s.card}>
                {/* A soft candle glow from above, drawn as one blurred light. */}
                <View style={s.glow} />
                <Ionicons name="flame" size={26} color="#F6C978" style={{ marginTop: 34 }} />
                <Text style={s.eyebrow}>{w.eyebrow}</Text>
                <View style={s.rule} />
                <View style={s.middle}>
                  <Text style={[s.verse, text.length > 220 && { fontSize: 17, lineHeight: 25 }]}>“{text}”</Text>
                  <Text style={s.reference}>
                    {verse.reference.toUpperCase()} · {verse.editionName}
                  </Text>
                </View>
                <BrandMark size={30} />
                <Text style={s.brand}>GRACE &amp; GATHER</Text>
                <Text style={s.tagline}>{w.tagline}</Text>
                {!!credit(verse.editionName) && <Text style={s.credit}>{credit(verse.editionName)}</Text>}
              </View>
            </View>
          </View>
          <View style={s.actions}>
            <Button title={w.send} loading={busy} onPress={() => void send()} />
            <Button title={w.close} secondary onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}
const s = StyleSheet.create({
  open: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, alignSelf: "flex-start" },
  openText: { color: colors.goldInk, fontSize: 15 },
  scrim: { flex: 1, backgroundColor: "#0B0807", alignItems: "center", justifyContent: "center", padding: 20, gap: 20 },
  actions: { width: "100%", maxWidth: 360, gap: 10 },
  card: {
    width: 360,
    height: 450,
    backgroundColor: "#1B1612",
    alignItems: "center",
    overflow: "hidden",
    paddingHorizontal: 30,
    paddingBottom: 22,
  },
  glow: {
    position: "absolute",
    top: 20,
    alignSelf: "center",
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#F2C47833",
    boxShadow: "0 0 90px 70px rgba(242, 196, 120, 0.22)",
  },
  eyebrow: { color: "#D9B974", fontSize: 10, letterSpacing: 3, marginTop: 18 },
  rule: { width: 26, height: 1, backgroundColor: "#C9A45C", opacity: 0.7, marginTop: 10 },
  middle: { flex: 1, justifyContent: "center", gap: 14 },
  verse: { color: "#F4EBDA", fontFamily: serif, fontSize: 21, lineHeight: 30, textAlign: "center" },
  reference: { color: "#D9B974", fontSize: 10.5, letterSpacing: 1.5, textAlign: "center" },
  brand: { color: "#F4EBDA", fontSize: 10, letterSpacing: 3, marginTop: 6 },
  tagline: { color: "#B7A993", fontSize: 10, fontStyle: "italic", fontFamily: serif, marginTop: 3 },
  credit: { color: "#8E8270", fontSize: 7, marginTop: 6, textAlign: "center" },
});
