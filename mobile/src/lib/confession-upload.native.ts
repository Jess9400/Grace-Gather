import { File } from "expo-file-system";
import { fetch } from "expo/fetch";
import { playableAudio, clearPlayback } from "./storage";
export async function uploadConfession(
  data: Record<string, unknown>,
  id: string,
  token: string,
) {
  try {
    const file = new File(await playableAudio(id));
    if (file.size < 20) throw Error("audio_empty");
    if (file.size > 5242880) throw Error("audio_too_large");
    const form = new FormData();
    form.append("data", JSON.stringify(data));
    // Send the Expo File itself. File.slice() constructs a React Native Blob
    // from a typed array, which throws on iPhone before any request is sent.
    // The decrypted temporary file has an .m4a extension; the server accepts
    // Apple's audio/x-m4a alias and normalizes it for storage and transcription.
    form.append("audio", file);
    const r = await fetch(
      process.env.EXPO_PUBLIC_SUPABASE_URL + "/functions/v1/confessions",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        },
        body: form,
      },
    );
    const result = await r.json();
    if (!r.ok) throw Error(result.error || "unavailable");
    return result;
  } finally {
    clearPlayback();
  }
}
