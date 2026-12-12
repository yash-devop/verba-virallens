import { Faq } from "@/components/landing/faq";
import { FinalCta } from "@/components/landing/final-cta";
import { LandingMotion } from "@/components/landing/reveal";
import { LandingNav } from "@/components/landing/landing-nav";

export default function Home() {
  return (
    <LandingMotion>
      <div className="flex min-h-dvh flex-col">
        <LandingNav />
        <main className="flex-1">
          <FinalCta />
          <Faq />
        </main>
      </div>
    </LandingMotion>
  );
}
