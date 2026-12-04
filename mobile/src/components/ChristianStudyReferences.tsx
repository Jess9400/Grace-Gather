import type { Language, Tradition } from "../lib/content";
import { christianStudyFallback } from "../lib/christian-study-fallback";
import { Disclosure } from "./CommunityControls";
import { Body } from "./quiet-ui";

/** Offer shared references explicitly instead of implying church endorsement. */
export default function ChristianStudyReferences({
  tradition,
  language,
  hasOwnStudy,
  available,
  children,
}: {
  tradition: Tradition;
  language: Language;
  hasOwnStudy: boolean;
  available: boolean;
  children: React.ReactNode;
}) {
  const offer = christianStudyFallback(
    tradition,
    language,
    hasOwnStudy,
    available,
  );
  if (!offer) return <>{children}</>;
  return (
    <Disclosure title={offer.view} summary={offer.message}>
      <Body small>{offer.notice}</Body>
      {children}
    </Disclosure>
  );
}
