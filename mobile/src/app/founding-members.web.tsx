import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import {
  Body,
  Button,
  Card,
  Heading,
  Screen,
  colors,
  serif,
} from "../components/quiet-ui";
import SignInForm from "../components/SignInForm";
import TermsAgreementNotice from "../components/TermsAgreementNotice";
import { useAccountSession } from "../lib/account";
import { useApp } from "../lib/state";
import { useFirstLanguage } from "../lib/first-language";
import { requireBackend, requireUser } from "../lib/backend";
import { membershipStatus } from "../lib/membership";
import { foundingCopy } from "../lib/founding-copy";
import copy from "../lib/membership-copy.json";

type Currency = "usd" | "brl";
async function request(action: "status" | "checkout", currency?: Currency) {
  const { data, error } = await requireBackend().functions.invoke(
    "founding-checkout",
    { body: { action, currency } },
  );
  if (error || !data) throw Error("unavailable");
  return data;
}
// Keep the preview independent of account and payment services until Apple
// confirms the offer. Opening sales also requires both server-side gates.
const previewOnly = true;

export default function FoundingMembers() {
  if (previewOnly) return <Offer signedIn={false} />;
  return <MembershipSession />;
}

function MembershipSession() {
  const { signedIn, unavailable, retry } = useAccountSession();
  const { profile } = useApp();
  const c = foundingCopy[useFirstLanguage(profile)];
  if (unavailable)
    return (
      <Screen header={false}>
        <Button title={c.retry} onPress={retry} />
      </Screen>
    );
  if (signedIn === null) return null;
  return <Offer key={String(signedIn)} signedIn={signedIn} />;
}

function Offer({ signedIn }: { signedIn: boolean }) {
  const { profile } = useApp();

  const fallback = useFirstLanguage(profile);
  const { result, lang } = useLocalSearchParams<{
    result?: string;
    lang?: string;
  }>();
  const language =
    lang === "en" || lang === "pt" || lang === "es" || lang === "ru"
      ? lang
      : fallback;
  const c = foundingCopy[language];
  const [status, setStatus] = useState<
    | "loading"
    | "open"
    | "closed"
    | "existing"
    | "currency_locked"
    | "pending"
    | "full"
    | "active"
    | "error"
  >(previewOnly ? "closed" : "loading");
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (previewOnly) return;
    let current = true;

    async function check() {
      if (signedIn) {
        const { user } = await requireUser();
        const member = await membershipStatus();
        if (!current) return;
        setEmail(user.email ?? "");
        if (member.founder) return setStatus("active");
        if (member.plan === "pro") return setStatus("existing");
        // A redirect alone never grants access.
        if (result === "return") return setStatus("pending");
      }
      const data = await request("status");
      if (current) setStatus(data.status === "open" ? "open" : "closed");
    }

    void check().catch(() => {
      if (current) setStatus("error");
    });
    return () => {
      current = false;
    };
  }, [signedIn, result, revision]);
  async function pay(currency: Currency) {
    if (previewOnly || !signedIn || status !== "open") return;
    setBusy(true);
    try {
      const data = await request("checkout", currency);
      if (
        data.status === "checkout" &&
        new URL(data.url).origin === "https://checkout.stripe.com"
      ) {
        window.location.assign(data.url);
        return;
      }
      setStatus(
        data.status === "currency_locked"
          ? "currency_locked"
          : data.status === "already_pro"
            ? "existing"
            : data.status === "full"
              ? "full"
              : data.status === "closed"
                ? "closed"
                : data.status === "pending"
                  ? "pending"
                  : "error",
      );
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen header={false} centered keyboard>
      <View
        style={{ maxWidth: 530, width: "100%", alignSelf: "center", gap: 18 }}
      >
        <Text
          style={{ color: colors.goldInk, letterSpacing: 3, fontWeight: "600" }}
        >
          GRACE &amp; GATHER
        </Text>
        <Heading>{status === "active" ? "✦ " + c.badge : c.title}</Heading>
        {status === "closed" && (
          <Text
            style={{ color: colors.goldInk, fontSize: 20, fontWeight: "600" }}
          >
            {c.closed}
          </Text>
        )}
        {status !== "active" && (
          <>
            <Body>{c.intro}</Body>
            <Card>
              <Text
                style={{
                  fontFamily: serif,
                  fontSize: 36,
                  color: colors.goldInk,
                }}
              >
                {language === "pt"
                  ? "R$ 349,90"
                  : language === "en"
                    ? "US$79.99"
                    : "79,99 USD"}
              </Text>
              <Body>{c.cardInfo}</Body>
              <Body>{copy[language].tools}</Body>
              <Body small>{copy[language].journal}</Body>
              <Body small>{copy[language].study}</Body>
              <Body small>{c.terms}</Body>
            </Card>
          </>
        )}
        {!!email && (
          <Body small>
            {c.account} · {email}
          </Body>
        )}
        {status === "open" ? (
          signedIn ? (
            <View style={{ gap: 12 }}>
              {(
                (language === "pt"
                  ? ["brl", "usd"]
                  : ["usd", "brl"]) as Currency[]
              ).map((currency) => (
                <Button
                  key={currency}
                  title={currency === "brl" ? c.payBrazil : c.pay}
                  onPress={() => pay(currency)}
                  disabled={busy}
                />
              ))}
            </View>
          ) : (
            <Card>
              <SignInForm language={language} />
              <TermsAgreementNotice language={language} action="signIn" />
            </Card>
          )
        ) : status !== "closed" ? (
          <Body>{status === "loading" ? "…" : c[status]}</Body>
        ) : null}
        {["pending", "error", "full", "currency_locked"].includes(status) && (
          <Button
            title={c.retry}
            onPress={() => {
              setStatus("loading");
              refresh((v) => v + 1);
            }}
          />
        )}
        <Button secondary title={c.home} onPress={() => router.replace("/")} />
      </View>
    </Screen>
  );
}
