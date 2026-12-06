import { useState } from "react";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Linking, StyleSheet, Text, View } from "react-native";
import { Body, External, Field, Row, colors } from "./quiet-ui";
import { Button as CompactButton } from "./community-ui";
import { Disclosure, TextAction } from "./CommunityControls";
import { ActivityRow } from "./ActivityRow";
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
  const [search, setSearch] = useState("");

  function searchGoogle() {
    const query = search.trim() ||
      [c("charitySearchQuery"), locationParts.join(", ")].filter(Boolean).join(" ");
    void Linking.openURL("https://www.google.com/search?q=" + encodeURIComponent(query));
  }

  return (
    <>
      <View style={styles.locationRow}>
        <Ionicons name="location-outline" size={18} color={colors.goldInk} accessible={false} />
        <Text style={styles.location}>{location || c("charityLocationNeeded")}</Text>
        <TextAction
          title={t("pChangeCity")}
          onPress={() => router.push("/preferences")}
        />
      </View>
      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <Field
            hideLabel
            label={c("charitySearchLabel")}
            placeholder={c("charitySearchLabel")}
            value={search}
            onChangeText={setSearch}
            maxLength={260}
            returnKeyType="search"
            onSubmitEditing={searchGoogle}
          />
        </View>
        <View>
          <CompactButton
            compact
            icon="search-outline"
            title="Google"
            accessibilityLabel={c("charitySearchGoogle")}
            onPress={searchGoogle}
          />
        </View>
      </View>
      {!rows.length && !!location && (
        <Body>{c(country && city.trim() ? "charityLocationEmpty" : "charityLocationNeeded")}</Body>
      )}
      {paging.items.map((row) => {
        if (row.kind === "country") {
          return (
            <ActivityRow
              key={row.directory.url}
              icon="globe-outline"
              title={row.directory.name}
              detail={c("charityCountryDirectory")}
              onPress={() => void Linking.openURL(row.directory.url)}
            />
          );
        }
        const { organization: o } = row;
        return (
          <Disclosure key={o.id} title={o.name} summary={t(o.kind)}>
            <Body>{o.address}</Body>
            {"headquarters" in o && o.headquarters && (
              <Body small>{t("headquarters")}</Body>
            )}
            <Body>{o.phone}</Body>
            <Row>
              <External compact title={c("charityContact")} url={o.contact} />
              <External compact title={c("charityVolunteer")} url={o.volunteer} />
              <External compact title={c("charityDonate")} url={o.donate} />
            </Row>
          </Disclosure>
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

const styles = StyleSheet.create({
  locationRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  location: { flex: 1, color: colors.muted, fontSize: 14, lineHeight: 21 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchField: { flex: 1, minWidth: 0 },
});
