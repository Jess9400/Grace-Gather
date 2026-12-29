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

async function request(action: "status" | "checkout") {
  const { data, error } = await requireBackend().functions.invoke(
    "founding-checkout",
    { body: { action } },
  );
  if (error || !data) throw Error("unavailable");
  return data;
}
export default function FoundingMembers() {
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

  const language = useFirstLanguage(profile),
    c = foundingCopy[language];
  const { result } = useLocalSearchParams<{ result?: string }>();
  const [status, setStatus] = useState<
    | "loading"
    | "open"
    | "closed"
    | "existing"
    | "pending"
    | "full"
    | "active"
    | "error"
  >("loading");
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  useEffect(() => {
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
  async function pay() {
    setBusy(true);
    try {
      const data = await request("checkout");
      if (
        data.status === "checkout" &&
        new URL(data.url).origin === "https://checkout.stripe.com"
      ) {
        window.location.assign(data.url);
        return;
      }
      setStatus(
        data.status === "already_pro"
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
                {language === "en" ? "US$79.99" : "79,99 USD"}
              </Text>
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
            <Button
              title={c.pay}
              onPress={pay}
              loading={busy}
              disabled={busy}
            />
          ) : (
            <Card>
              <SignInForm language={language} />
              <TermsAgreementNotice language={language} action="signIn" />
            </Card>
          )
        ) : (
          <Body>{status === "loading" ? "…" : c[status]}</Body>
        )}
        {["pending", "error", "full"].includes(status) && (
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
