import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { communityCopy } from "../lib/community-copy";
import { useApp } from "../lib/state";
import { TextAction } from "./CommunityControls";
import { colors } from "./quiet-ui";

const PAGE_SIZE = 10;

export function usePagination<T>(rows: T[], pageSize = PAGE_SIZE) {
  const [requested, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(requested, pages - 1);
  if (requested !== page) setPage(page);
  return {
    items: rows.slice(page * pageSize, (page + 1) * pageSize),
    page,
    pages,
    onPageChange: setPage,
  };
}

export function Pagination({
  page, pages, onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (next: number) => void;
}) {
  const { profile: { language } } = useApp();
  if (pages < 2) return null;
  return (
    <View style={s.row}>
      <TextAction
        icon="chevron-back"
        title={communityCopy(language, "previousPage")}
        disabled={page === 0}
        onPress={() => onPageChange(page - 1)}
      />
      <Text accessibilityLiveRegion="polite" style={s.count}>
        {(page + 1).toLocaleString(language)} / {pages.toLocaleString(language)}
      </Text>
      <TextAction
        icon="chevron-forward"
        title={communityCopy(language, "nextPage")}
        disabled={page + 1 === pages}
        onPress={() => onPageChange(page + 1)}
      />
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  count: { color: colors.muted, fontSize: 14 },
});
