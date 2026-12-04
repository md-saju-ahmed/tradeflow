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
import { optionalCurrentAccount } from "@/lib/current-account";

export async function LandingPage() {
  const account = await optionalCurrentAccount();
  const workspaceHref = account
    ? account.organization_id && account.role
      ? "/dashboard"
      : "/onboarding"
    : null;
  return (
    <div className="tradeflow-landing">
      <IconSprite />
      <a className="skip" href="#main">
        Skip to content
      </a>
      <SiteHeader workspaceHref={workspaceHref} />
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
