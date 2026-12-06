import { useApp } from "../lib/state";
import { testimonyCopy } from "../lib/testimony-copy";
import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  Body,
  Heading,
  Button,
  Notice,
  Busy,
} from "./community-ui";
import { testimony, type Testimony } from "../lib/discover";
import { communityCopy } from "../lib/community-copy";
import ActionOptions, { type ActionOption } from "./ActionOptions";
import { ActivityRow } from "./ActivityRow";
import PreviewDialog from "./PreviewDialog";
export default function MyTestimoniesList() {
  const { profile } = useApp(),
    t = (k: string) => testimonyCopy(profile.language, k);
  const [items, setItems] = useState<Testimony[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [removing, setRemoving] = useState<Testimony | null>(null),
    [deleting, setDeleting] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await testimony("mine"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  async function remove(id: string) {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      await testimony("delete", { id });
      setItems((previous) => previous.filter((item) => item.id !== id));
      setRemoving(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }
  return (
    <>
      <Button
        title={t("share")}
        onPress={() => router.push("/testimonies/edit")}
      />
      <Notice text={error} />
      {!!error && (
        <Button
          secondary
          title={t("account")}
          onPress={() => router.push("/account")}
        />
      )}
      {loading && <Busy />}
      {!loading && !error && !items.length && <Body>{t("empty")}</Body>}
      {items.map((item) => {
        const edit = () => router.push({ pathname: "/testimonies/edit", params: { id: item.id } });
        const actions: ActionOption[] = [
          { title: t("editButton"), icon: "create-outline", onPress: edit },
        ];
        if (item.status === "published") {
          actions.push({
            title: t("view"),
            icon: "eye-outline",
            onPress: () => router.push({ pathname: "/story/[id]", params: { id: `testimony-${item.id}` } }),
          });
        }
        actions.push({ title: t("delete"), icon: "trash-outline", destructive: true, onPress: () => { setError(""); setRemoving(item); } });
        return (
          <ActivityRow
            key={item.id}
            icon="book-outline"
            title={item.title}
            eyebrow={t(item.status)}
            disabled={deleting}
            onPress={edit}
            accessory={
              <ActionOptions
                label={`${communityCopy(profile.language, "moreActions")} · ${item.title}`}
                actions={actions}
                disabled={deleting}
              />
            }
          />
        );
      })}
      {removing && (
        <PreviewDialog
          visible
          busy={deleting}
          onClose={() => setRemoving(null)}
          closeLabel={t("keep")}
        >
          <Heading>{removing.title}</Heading>
          <Body>{t("deleteConfirm")}</Body>
          <Notice text={error} />
          <Button
            title={t("deleteButton")}
            loading={deleting}
            disabled={deleting}
            onPress={() => void remove(removing.id)}
          />
          <Button secondary title={t("keep")} disabled={deleting} onPress={() => setRemoving(null)} />
        </PreviewDialog>
      )}
    </>
  );
}
