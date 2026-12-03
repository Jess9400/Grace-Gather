import { useEffect, useRef, useState } from "react";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { randomUUID } from "expo-crypto";
import { Notice, colors } from "./ui";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { recordingCopy, recordingTime } from "../lib/recording-copy";
import { protectAudio, removeAudio, getItem, setItem, removeItem } from "../lib/storage";
import { Language, copy } from "../lib/content";
export default function Recorder({
  language,
  value,
  onChange,
  onBusyChange,
}: {
  language: Language;
  value?: string;
  onChange: (id?: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const c = recordingCopy(language);
  const state = useAudioRecorderState(recorder);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const wasRecording = useRef(false),
    saving = useRef(false);
  const elapsed = useRef(0);
  const [savedDuration, setSavedDuration] = useState<number | null>(null);
  useEffect(() => {
    if (state.isRecording) elapsed.current = Math.max(elapsed.current, state.durationMillis);
  }, [state.isRecording, state.durationMillis]);
  useEffect(() => {
    let active = true;
    if (!value) return;
    void getItem(`recording-duration:${value}`).then(raw => {
      const duration = Number(raw);
      if (active) setSavedDuration(duration > 0 ? duration : null);
    }).catch(() => {});
    return () => { active = false; };
  }, [value]);
  useEffect(() => {
    onBusyChange(state.isRecording || busy);
  }, [state.isRecording, busy, onBusyChange]);
  useEffect(() => {
    if (state.isRecording) wasRecording.current = true;
    if (
      wasRecording.current &&
      !state.isRecording &&
      recorder.uri &&
      !saving.current
    ) {
      wasRecording.current = false;
      saving.current = true;
      setBusy(true);
      protectAudio(recorder.uri, randomUUID())
        .then(async id => {
          const duration = Math.max(elapsed.current, state.durationMillis);
          setSavedDuration(duration > 0 ? duration : null);
          if (duration > 0) await setItem(`recording-duration:${id}`, String(duration)).catch(() => {});
          onChange(id);
        })
        .catch(() => setError(copy(language, "storageError")))
        .finally(() => {
          saving.current = false;
          setBusy(false);
        });
    }
  }, [state.isRecording, state.durationMillis, recorder.uri, language, onChange]);
  async function start() {
    if (saving.current || busy || state.isRecording) return;
    setError("");
    setBusy(true);
    elapsed.current = 0;
    setSavedDuration(null);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError(copy(language, "micError"));
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: 300 });
    } catch {
      setError(copy(language, "micError"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Notice text={error} />
      <View style={s.recording}>
        <Ionicons
          name={value ? "checkmark-circle-outline" : "mic-outline"}
          size={30}
          color={colors.ink}
        />
        <Text style={s.status} accessibilityLiveRegion="polite">
          {busy
            ? c.saving
            : value
              ? c.saved
              : state.isRecording
                ? c.recording
                : c.ready}
        </Text>
        {(!value || savedDuration !== null) && <Text
          style={s.timer}
          accessibilityLabel={recordingTime(value ? savedDuration! : state.durationMillis)}
        >
          {recordingTime(value ? savedDuration! : state.durationMillis)}
        </Text>}
        <Text style={s.limit}>{c.limit}</Text>
        {busy ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              value ? c.remove : state.isRecording ? c.stop : c.start
            }
            onPress={() => {
              if (value)
                void removeAudio(value)
                  .then(async () => {
                    await removeItem(`recording-duration:${value}`).catch(() => {});
                    elapsed.current = 0;
                    setSavedDuration(null);
                    onChange(undefined);
                  })
                  .catch(() => setError(copy(language, "storageError")));
              else if (state.isRecording)
                void Promise.resolve().then(() => {
                  elapsed.current = Math.max(elapsed.current, recorder.getStatus().durationMillis);
                  return recorder.stop();
                })
                  .catch(() => setError(copy(language, "micError")));
              else void start();
            }}
            style={s.control}
          >
            <Ionicons
              name={
                value ? "trash-outline" : state.isRecording ? "stop" : "mic"
              }
              size={25}
              color={colors.paper}
            />
          </Pressable>
        )}
        <Text style={s.status}>
          {value ? c.remove : state.isRecording ? c.stop : c.start}
        </Text>
      </View>
    </>
  );
}
const s = StyleSheet.create({
  recording: {
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
    backgroundColor: colors.white,
    borderRadius: 18,
  },
  status: { color: colors.ink, fontSize: 15, textAlign: "center" },
  timer: {
    color: colors.ink,
    fontSize: 46,
    fontVariant: ["tabular-nums"],
    fontWeight: "500",
  },
  limit: { color: colors.muted, fontSize: 13 },
  control: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
});
