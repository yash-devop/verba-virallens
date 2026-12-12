import Link from "next/link";

import { Button, Container } from "@repo/ui";
import { Reveal } from "./reveal";
import { SweepUnderline } from "./sweep";
import { TryAsking } from "./try-asking";

export function FinalCta() {
  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden border-b border-border-lighter py-10 sm:py-16 lg:py-20">
      <Container size="lg" className="relative">
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div>
            <Reveal>
              <h1 className="text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl md:text-6xl">
                Ask the PDF.{" "}
                <span className="relative inline-block sm:whitespace-nowrap">
                  Get the page.
                  <SweepUnderline />
                </span>
              </h1>
            </Reveal>

            <Reveal delay={0.08}>
              <p className="mt-6 max-w-md text-base leading-relaxed text-foreground-lighter sm:text-lg">
                Upload a document, ask a real question, and read the answer
                with the passage it came from.
              </p>
            </Reveal>

            <Reveal delay={0.16}>
              <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row">
                <Button
                  size="lg"
                  className="w-full sm:w-auto"
                  render={<Link href="/signup" />}
                >
                  Start free
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto"
                  render={<Link href="/login" />}
                >
                  Sign in
                </Button>
              </div>
            </Reveal>
          </div>

          <Reveal delay={0.1}>
            <TryAsking />
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
