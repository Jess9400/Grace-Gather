import { useLocales } from "expo-localization";
import { useApp } from "./state";
import { withRegion } from "./help-lines";

// The person's language and country for choosing a helpline: the country from
// their profile, or the phone's region when they never chose one.
export function useHelpPlace() {
  const { profile } = useApp();
  const region = useLocales()[0]?.regionCode;
  return withRegion(
    { language: profile.language, country: profile.country },
    region,
  );
}
