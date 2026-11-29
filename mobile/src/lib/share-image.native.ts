import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

// The phone turns the card into a 1080×1350 picture (the size Instagram and
// WhatsApp show best) and opens the share sheet. Only the verse is on it.
export const canShareImage = true;
export async function shareCardImage(card: unknown, title: string) {
  const uri = await captureRef(card as Parameters<typeof captureRef>[0], {
    format: "png",
    quality: 1,
    result: "tmpfile",
    width: 1080,
    height: 1350,
  });
  await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: title });
}
