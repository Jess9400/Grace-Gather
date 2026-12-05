import { useState } from "react";
import { router } from "expo-router";
import { Linking } from "react-native";
import { Body, Card, Subheading, Button, External, Field } from "./quiet-ui";
import { Button as CompactButton } from "./community-ui";
import { Pagination, usePagination } from "./Pagination";
import { useApp } from "../lib/state";
import { copy, localOrganizations, type Profile } from "../lib/content";
import { communityCopy } from "../lib/community-copy";
import countries from "../generated/countries.json";

const countryDirectories: Partial<Record<string, { name: string; url: string }>> = {
  BR: { name: "Atados", url: "https://atados.com.br/vagas" },
  CA: { name: "Food Banks Canada", url: "https://foodbankscanada.ca/find-a-food-bank/" },
  ES: { name: "FESBAL", url: "https://rrss.fesbal.org.es/contacto" },
  GB: { name: "Trussell", url: "https://www.trussell.org.uk/emergency-food/find-a-foodbank" },
  PT: { name: "Banco Alimentar", url: "https://campanha.bancoalimentar.pt/bancos-alimentares" },
  US: { name: "Feeding America", url: "https://www.feedingamerica.org/find-your-local-foodbank" },
};

export default function NearYouOrganizations() {
  const { profile } = useApp();
  return (
    <OrganizationList
      key={JSON.stringify([profile.country, profile.region, profile.city])}
      profile={profile}
    />
  );
}

function OrganizationList({ profile }: { profile: Profile }) {
  const { language, city, region } = profile;
  const country = profile.country.trim().toUpperCase();
  const countryName = countries.find((item) => item.code === country)?.[language];
  const locationParts = [city.trim(), region.trim(), countryName].filter(Boolean);
  const location = locationParts.join(" · ");
  const orgs = localOrganizations(profile);
  const directory = countryDirectories[country];
  const rows = [
    ...orgs.map((organization) => ({ kind: "city" as const, organization })),
    ...(directory ? [{ kind: "country" as const, directory }] : []),
  ];
  const paging = usePagination(rows, 6);
  const t = (key: string) => copy(language, key);
  const c = (key: string) => communityCopy(language, key);
  const [search, setSearch] = useState(() =>
    [c("charitySearchQuery"), locationParts.join(", ")].filter(Boolean).join(" "),
  );

  function searchGoogle() {
    const query = search.trim();
    if (query) void Linking.openURL("https://www.google.com/search?q=" + encodeURIComponent(query));
  }

  return (
    <>
      <Body>{location || c("charityLocationNeeded")}</Body>
      <Button
        secondary
        title={t("pChangeCity")}
        onPress={() => router.push("/preferences")}
      />
      <Field
        label={c("charitySearchLabel")}
        value={search}
        onChangeText={setSearch}
        maxLength={260}
        returnKeyType="search"
        onSubmitEditing={searchGoogle}
      />
      <CompactButton
        compact
        icon="search-outline"
        title={c("charitySearchGoogle")}
        disabled={!search.trim()}
        onPress={searchGoogle}
      />
      {!rows.length && !!location && (
        <Body>{c(country && city.trim() ? "charityLocationEmpty" : "charityLocationNeeded")}</Body>
      )}
      {paging.items.map((row) => {
        if (row.kind === "country") {
          return (
            <Card key={row.directory.url}>
              <Subheading>{row.directory.name}</Subheading>
              <Body small>{c("charityCountryDirectory")}</Body>
              <External title={c("charityOpenDirectory")} url={row.directory.url} />
            </Card>
          );
        }
        const { organization: o } = row;
        return (
          <Card key={o.id}>
            <Subheading>{o.name}</Subheading>
            <Body small>{t(o.kind)}</Body>
            <Body>{o.address}</Body>
            {"headquarters" in o && o.headquarters && (
              <Body small>{t("headquarters")}</Body>
            )}
            <Body>{o.phone}</Body>
            <External title={t("contactOrg")} url={o.contact} />
            <External title={t("volunteer")} url={o.volunteer} />
            <External title={t("donate")} url={o.donate} />
          </Card>
        );
      })}
      <Pagination {...paging} />
      {!!orgs.length && (
        <>
          <Body small>{t("orgNote")}</Body>
          <Body small>{t("checkedOrganizations")}</Body>
        </>
      )}
    </>
  );
}
