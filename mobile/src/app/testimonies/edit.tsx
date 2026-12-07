import { label } from "../../lib/labels";
import { Pressable, ScrollView, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { testimonyCopy } from "../../lib/testimony-copy";
import { backend } from "../../lib/backend";
import { useEffect, useState, useRef } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Card,
  Button,
  Field,
  Notice,
  Chip,
  Subheading,
  colors,
} from "../../components/community-ui";
import { TextAction } from "../../components/CommunityControls";
import { testimony, Testimony } from "../../lib/discover";
import { useApp } from "../../lib/state";
import { useInterfaceCopy } from "../../lib/use-interface-copy";
import PreviewDialog from "../../components/PreviewDialog";
import { mayWrite } from "../../lib/community-write";
export default function EditTestimony() {
  const submitting = useRef(false);
  const tr = useInterfaceCopy();
  const { id } = useLocalSearchParams<{ id?: string }>(),
    { profile } = useApp(),
    t = (k: string) => testimonyCopy(profile.language, k);
  const [draft, setDraft] = useState<Testimony>(),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [name, setName] = useState(profile.name),
    [tags, setTags] = useState(""),
    [anonymous, setAnonymous] = useState(false),
    [preview, setPreview] = useState(false),
    [agree, setAgree] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState(false),
    [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    void backend?.auth.getSession().then((x) => setSignedIn(!!x.data.session));
    const s = backend?.auth.onAuthStateChange((_e, session) =>
      setSignedIn(!!session),
    );
    return () => s?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (id)
      void testimony("read", { id })
        .then((d: Testimony) => {
          setDraft(d);
          setTitle(d.title);
          setBody(d.body);
          setName(d.display_name);
          setTags(d.tags.join(", "));
          setAnonymous(d.anonymous);
        })
        .catch((e) => setError(e.message));
  }, [id]);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const valid =
    title.trim().length >= 3 &&
    body.trim().length >= 20 &&
    (anonymous || name.trim().length > 0) &&
    tags.split(",").filter((x) => x.trim()).length <= 5;
  async function save(publish: boolean) {
    if (submitting.current) return;
    // A shared story is checked by AI; the person agrees to that first.
    // Saving a draft stays private and needs no answer.
    if (publish && !(await mayWrite(profile.language))) return;
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const d = await testimony(publish ? "publish" : "draft", {
        id: draft?.id,
        title,
        body,
        displayName: anonymous ? name || "Anonymous member" : name,
        anonymous,
        tags: tags
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        language: draft?.language ?? profile.language,
        revision: draft?.revision,
        previewed: preview && agree,
        audience: "discover_public",
      });
      setDraft(d);
      if (publish) setDone(true);
      else setError(t("draftSaved"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (done)
    return (
      <Screen back home>
        <Heading>{t("sent")}</Heading>
        <Body>{t("sentNote")}</Body>
        <Button
          title={t("mine")}
          onPress={() => router.dismissTo("/my-activity")}
        />
      </Screen>
    );
  return (
    <Screen back home keyboardAware scrollRef={scroll}>
      <Heading>{t(draft ? "edit" : "share")}</Heading>
      <Notice text={error} />
      {!signedIn && (
        <Button
          secondary
          title={label(profile.language, "signIn")}
          onPress={() => router.push("/sign-in")}
        />
      )}
      <PreviewDialog visible={preview} busy={busy} onClose={() => { setPreview(false); setAgree(false); }} closeLabel={tr("Close preview")}>
          <Heading>{t("preview")}</Heading>
          <Notice text={error} />
          <Card>
            <Body small>
              {t("label")} · {anonymous ? t("anonymousName") : name}
            </Body>
            <Subheading>{title}</Subheading>
            <Body>{body}</Body>
            {!!tags && <Body small>{tags}</Body>}
          </Card>
          <Body>{t("audience")}</Body>
          <Body small>{t("reviewNotice")}</Body>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agree }}
            onPress={() => setAgree(!agree)}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <Ionicons
              name={agree ? "checkbox" : "square-outline"}
              size={22}
              color={colors.ink}
              accessible={false}
            />
            <Text
              style={{
                flex: 1,
                color: colors.ink,
                fontSize: 15,
                lineHeight: 22,
              }}
            >
              {t("agree")}
            </Text>
          </Pressable>
          <Button
            title={busy ? tr("Sharing…") : t("publish")}
            loading={busy}
            disabled={!agree || busy}
            onPress={() => void save(true)}
          />
          <TextAction
            title={t("keepEditing")}
            disabled={busy}
            onPress={() => {
              setPreview(false);
              setAgree(false);
            }}
          />
      </PreviewDialog>
        <>
          <Body small>{t("intro")}</Body>
          {draft?.status === "rejected" && !!draft.rejection_reason && (
            <Notice text={`${t("note")} · ${draft.rejection_reason}`} />
          )}
          {draft?.status === "published" && (
            <Body small>{t("editNotice")}</Body>
          )}
          <Field
            label={t("title")}
            value={title}
            onChangeText={setTitle}
            maxLength={160}
          />
          {/* Each rule shows only while it is not met, so the reason the
              buttons are not ready is always on screen. */}
          {title.trim().length > 0 && title.trim().length < 3 && <Body small>{t("titleMin")}</Body>}
          <Field
            label={t("body")}
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={20000}
            style={{ minHeight: 250, textAlignVertical: "top" }}
          />
          {body.trim().length < 20 && (
            <Body small>{t("bodyMin").replace("{n}", String(20 - body.trim().length))}</Body>
          )}
          <Field
            label={t("topics")}
            value={tags}
            onChangeText={setTags}
            maxLength={200}
          />
          {tags.split(",").filter((x) => x.trim()).length > 5 && <Body small>{t("tooManyTopics")}</Body>}
          <Chip
            compact
            title={t("anonymous")}
            selected={anonymous}
            onPress={() => setAnonymous(!anonymous)}
          />
          {!anonymous && (
            <Field
              label={t("name")}
              value={name}
              onChangeText={setName}
              maxLength={60}
            />
          )}
          {!anonymous && !name.trim() && <Body small>{t("nameNeeded")}</Body>}
          <Body small>{t("privacy")}</Body>
          <Button
            title={t("previewButton")}
            disabled={!valid || busy}
            onPress={() => {
              setError("");
              setPreview(true);
            }}
          />
          <TextAction
            title={t("draftButton")}
            disabled={!valid || busy}
            onPress={() => void save(false)}
          />
          {busy && <Body small>{tr("Saving…")}</Body>}
        </>
    </Screen>
  );
}
