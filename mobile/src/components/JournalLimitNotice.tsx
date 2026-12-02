import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Language } from "../lib/content";
import type { Membership, UpgradeReason } from "../lib/membership";
import { journalLimitNotice } from "../lib/journal-allowance";
import copy from "../lib/journal-allowance-copy.json";
import { colors, serif } from "./quiet-ui";

export default function JournalLimitNotice({ reason, member, language, onClose, onWrite, onJournal }: {
  reason: UpgradeReason | null;
  member: Membership;
  language: Language;
  onClose: () => void;
  onWrite: () => void;
  onJournal: () => void;
}) {
  const notice = journalLimitNotice(reason, member, language);
  if (!notice) return null;
  const c = copy[language];
  const reset = new Date(member.resetsAt).toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
  return <View style={s.content}>
    <Text style={s.eyebrow}>{c.eyebrow}</Text>
    <Text style={s.title} accessibilityRole="header">{notice.title}</Text>
    <Text style={s.intro}>{notice.intro}</Text>
    <View style={s.counts}>
      {[[notice.entries, notice.entryLabel], [notice.followups, notice.replyLabel]].map(([count, label]) =>
        <View key={label} style={s.count}>
          <Text style={[s.number, count === 0 && s.empty]}>{count}</Text>
          <Text style={s.label}>{label}</Text>
        </View>)}
    </View>
    <Text style={s.rule}>{c.rule}</Text>
    <View style={s.reset}>
      <Ionicons name="time-outline" size={16} color={colors.goldInk} />
      <Text style={s.resetText}>{notice.reset.replace("{date}", reset)}</Text>
    </View>
    {notice.canWrite ? <>
      <Pressable accessibilityRole="button" onPress={onWrite} style={s.action}>
        <Text style={s.actionText}>{c.newEntry}</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.paper} />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onClose} style={s.back}><Text style={s.backText}>{c.back}</Text></Pressable>
    </> : <Pressable accessibilityRole="button" onPress={onJournal} style={s.action}>
      <Text style={s.actionText}>{notice.exhausted ? c.done : c.savedEntry}</Text>
      <Ionicons name="arrow-forward" size={18} color={colors.paper} />
    </Pressable>}
  </View>;
}
const s = StyleSheet.create({
  content: { gap: 16 },
  eyebrow: { color: colors.goldInk, fontSize: 10, fontWeight: "600", letterSpacing: 1.5 },
  title: { color: colors.ink, fontFamily: serif, fontSize: 28, lineHeight: 34 },
  intro: { color: colors.muted, fontSize: 15, lineHeight: 24 },
  counts: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  count: { flex: 1, minWidth: 110, backgroundColor: colors.pale, borderRadius: 14, padding: 15, gap: 5 },
  number: { fontFamily: serif, color: colors.ink, fontSize: 32, lineHeight: 38 },
  empty: { color: colors.muted },
  label: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  rule: { color: colors.muted, fontSize: 12, lineHeight: 19 },
  reset: { flexDirection: "row", alignItems: "flex-start", gap: 9, borderTopWidth: 1, borderColor: colors.line, paddingTop: 16 },
  resetText: { color: colors.muted, fontSize: 12, lineHeight: 19, flex: 1 },
  action: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 15, minHeight: 48, backgroundColor: colors.green, borderRadius: 13, paddingHorizontal: 16, paddingVertical: 13, maxWidth: "100%" },
  actionText: { color: colors.paper, fontWeight: "600", fontSize: 14, flexShrink: 1 },
  back: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  backText: { color: colors.muted, fontSize: 13, lineHeight: 20 },
});
