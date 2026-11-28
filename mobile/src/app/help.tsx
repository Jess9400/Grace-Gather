import { Body, External, Heading, Screen } from "../components/quiet-ui";
import { HelplineButtons } from "../components/HelpLine";
import { useApp } from "../lib/state";
import { safetyCopy } from "../lib/safety-copy";
import { helplineNumbers, helplineText, helplineUrl } from "../lib/help-lines";
import { useHelpPlace } from "../lib/use-help-place";

export default function Help() {
  const { profile } = useApp();
  const t = safetyCopy(profile.language);
  // Where the number is certain (988 in the US and Canada, CVV 188 in Brazil),
  // one tap reaches a person before any of the lists below.
  const place = useHelpPlace();
  const numbers = helplineNumbers(place);
  return <Screen back>
    <Heading>{t.heading}</Heading>
    <Body>{t.intro}</Body>
    {numbers && <>
      <Body>{helplineText(place)}</Body>
      <HelplineButtons numbers={numbers} url={helplineUrl(place)} />
    </>}
    <Body small>{t.choose}</Body>
    <External title={t.brazil} url="https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s/suicidio-prevencao/suicidio-prevencao" />
    <External title={t.usa} url="https://findahelpline.com/countries/us" />
    <External title={t.other} url="https://findahelpline.com" />
    <Body small>{t.privacy}</Body>
  </Screen>;
}
