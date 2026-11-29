import { IconSprite } from "./icon-sprite";
import { SiteHeader } from "./site-header";
import { HeroSection } from "./hero-section";
import { AudienceSection } from "./audience-section";
import { ChallengeSection } from "./challenge-section";
import { ProductCapabilities } from "./product-capabilities";
import { WorkflowSection } from "./workflow-section";
import { TeamsSection } from "./teams-section";
import { FaqSection } from "./faq-section";
import { ClosingSection } from "./closing-section";
import { SiteFooter } from "./site-footer";

export function LandingPage() {
  return (
    <div className="tradeflow-landing">
      <IconSprite />
      <a className="skip" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <HeroSection />
        <AudienceSection />
        <ChallengeSection />
        <ProductCapabilities />
        <WorkflowSection />
        <TeamsSection />
        <FaqSection />
        <ClosingSection />
      </main>
      <SiteFooter />
    </div>
  );
}
