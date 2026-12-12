"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useState } from "react";

import { cn } from "@/lib/cn";
import { enterSpring, fadeTransition } from "./motion";
import { Caret } from "./sweep";

/**
 * Illustrative of the use case, not claims about capability: these are the kind
 * of question someone actually asks a contract, a policy, or a spec — paired
 * with the answer and the passage it would come back with.
 */
type Citation = {
  index: number;
  file: string;
  page: number;
  snippet: string;
};

type Exchange = {
  question: string;
  answer: string;
  citations: [Citation, ...Citation[]];
};

const EXCHANGES: [Exchange, ...Exchange[]] = [
  {
    question: "What does the termination clause say?",
    answer:
      "Either party can end it for cause on 30 days' written notice. Only the Customer can exit for convenience — 60 days, fees due to that date.",
    citations: [
      {
        index: 1,
        file: "vendor-agreement.pdf",
        page: 8,
        snippet:
          "8.2 Either party may terminate this Agreement on thirty (30) days' written notice if a material breach remains uncured.",
      },
      {
        index: 2,
        file: "vendor-agreement.pdf",
        page: 9,
        snippet:
          "8.3 The Customer may terminate for convenience on sixty (60) days' written notice, paying all fees accrued to that date.",
      },
    ],
  },
  {
    question: "Which clause covers subcontractors?",
    answer:
      "Section 5.3. A subcontractor needs written approval first, and the Vendor stays liable for their work as if it were its own.",
    citations: [
      {
        index: 1,
        file: "vendor-agreement.pdf",
        page: 14,
        snippet:
          "5.3 The Vendor shall not engage any subcontractor without the Customer's prior written approval, and remains liable for their acts.",
      },
    ],
  },
  {
    question: "Does this cover data processing?",
    answer:
      "Yes. The addendum sits alongside the agreement, names the processor and the data categories, and requires breach notice inside 24 hours.",
    citations: [
      {
        index: 1,
        file: "dpa-2025.pdf",
        page: 2,
        snippet:
          "This Data Processing Addendum forms part of the Agreement and governs all Personal Data processed under it.",
      },
      {
        index: 2,
        file: "msa-2025.pdf",
        page: 11,
        snippet:
          "11.4 The parties shall comply with the Data Processing Addendum at Schedule 3, which prevails over this section.",
      },
    ],
  },
  {
    question: "What happens if I pay late?",
    answer:
      "Invoices run Net 30. Overdue amounts accrue 1.5% a month, and the Vendor can pause work once payment is 15 days past due.",
    citations: [
      {
        index: 1,
        file: "invoice-terms.pdf",
        page: 1,
        snippet:
          "Payment is due within thirty (30) days of the invoice date. Overdue amounts accrue interest at 1.5% per month.",
      },
    ],
  },
];

const CYCLE_MS = 7800;
const TICK_MS = 40;

const T = {
  answerStart: 1000,
  answerEnd: 3400,
  citations: 3500,
  fadeOut: 7400,
} as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * One question, the answer as it streams, and the passage it was pulled from.
 * Lives in its own component so remounting per exchange resets the open
 * citation — the alternative is a `setState` inside an effect, which the lint
 * rules reject and which briefly paints the previous selection.
 */
function ExchangeMoment({
  exchange,
  answerProgress,
  typing,
  citationsShown,
  contentOpacity,
}: {
  exchange: Exchange;
  answerProgress: number;
  typing: boolean;
  citationsShown: boolean;
  contentOpacity: number;
}) {
  const passageId = useId();
  const [openIndex, setOpenIndex] = useState(0);
  const active = exchange.citations[openIndex] ?? exchange.citations[0];

  return (
    <div>
      <div className="mt-5 flex min-h-[4.75rem] items-start">
        {/* Enter-only, deliberately. `AnimatePresence mode="wait"` holds the
            new child back until the exit animation reports done, so a stalled
            rAF (backgrounded tab) freezes the text on one question forever.
            Keying alone remounts and replays the entrance, which reads the
            same at this duration. */}
        <motion.p
          className="text-balance text-xl leading-snug tracking-[-0.01em] sm:text-2xl"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={fadeTransition}
        >
          {exchange.question}
          {!typing && <Caret />}
        </motion.p>
      </div>

      <motion.div animate={{ opacity: contentOpacity }}>
        {/* Reserved height, deliberately. The answer streams in token by token,
            so a min-height lets the card grow as it types and shoves the fold
            around; the answers are written to fit this box instead. */}
        <div className="mt-3 h-[6.5rem] overflow-hidden sm:h-[5rem]">
          <p className="text-pretty text-sm leading-relaxed text-foreground-light">
            {exchange.answer.slice(
              0,
              Math.round(answerProgress * exchange.answer.length),
            )}
            {typing && <Caret className="bg-foreground-light" />}
          </p>
        </div>

        {/* Citations keep the product's chrome — [n], filename, page — so the
            card reads as the app rather than an illustration of it. */}
        <div
          role="group"
          aria-label="Sources"
          className="mt-1 flex flex-wrap items-center gap-1.5"
        >
          {exchange.citations.map((citation, index) => {
            const isOpen = citation.index === active.index;
            return (
              <motion.button
                key={`${citation.file}-${citation.index}`}
                type="button"
                aria-pressed={isOpen}
                aria-controls={passageId}
                onClick={() => setOpenIndex(index)}
                initial={{ opacity: 0, y: 6 }}
                animate={{
                  opacity: citationsShown ? 1 : 0,
                  y: citationsShown ? 0 : 6,
                }}
                transition={{
                  ...enterSpring,
                  delay: citationsShown ? index * 0.07 : 0,
                }}
                className={cn(
                  "inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-xxs transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-ui)]",
                  isOpen
                    ? "border-primary/40 bg-primary-lighter text-primary-500"
                    : "border-border-lighter bg-background text-foreground-light hover:bg-foreground-lighter/10 hover:text-foreground",
                )}
              >
                <span className="shrink-0 font-medium tabular-nums">
                  [{citation.index}]
                </span>
                <span className="truncate">{citation.file}</span>
                <span className="shrink-0 text-foreground-lighter">
                  · p. {citation.page}
                </span>
              </motion.button>
            );
          })}
        </div>

        {/* The passage itself. Quoted against a page number in the margin so
            the answer is visibly anchored to a place in the document. */}
        <motion.div
          id={passageId}
          key={`${active.file}-${active.index}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: citationsShown ? 1 : 0, y: 0 }}
          transition={fadeTransition}
          className="mt-3 flex h-[5.25rem] gap-3 overflow-hidden border-t border-border-lighter pt-3 sm:h-[4.5rem]"
        >
          <span className="shrink-0 pt-px text-right font-mono text-[10px] leading-relaxed tabular-nums text-foreground-lighter">
            p.{active.page}
          </span>
          <p className="line-clamp-3 text-xs leading-relaxed text-foreground-light">
            <span className="text-foreground-lighter">&ldquo;</span>
            {active.snippet}
            <span className="text-foreground-lighter">&rdquo;</span>
          </p>
        </motion.div>
      </motion.div>
    </div>
  );
}

function TryAsking() {
  const reduceMotion = useReducedMotion();
  // Starts at the answered state so the first paint — including the
  // server-rendered one — shows the question, the answer, and the citations.
  // Beginning at zero would open the fold on an empty card, and a no-JS load
  // would show nothing at all.
  const [step, setStep] = useState<{ index: number; elapsed: number }>({
    index: 0,
    elapsed: T.citations,
  });
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (reduceMotion || held) return;
    const id = setInterval(() => {
      setStep((current) => {
        const next = current.elapsed + TICK_MS;
        return next >= CYCLE_MS
          ? { index: (current.index + 1) % EXCHANGES.length, elapsed: 0 }
          : { ...current, elapsed: next };
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [reduceMotion, held]);

  const exchange = EXCHANGES[step.index] ?? EXCHANGES[0];
  const elapsed = reduceMotion ? T.citations : step.elapsed;

  const answerProgress = reduceMotion
    ? 1
    : clamp01((elapsed - T.answerStart) / (T.answerEnd - T.answerStart));
  const typing =
    !reduceMotion && elapsed >= T.answerStart && elapsed < T.answerEnd;
  const citationsShown = reduceMotion || elapsed >= T.citations;
  const contentOpacity = reduceMotion
    ? 1
    : elapsed > T.fadeOut
      ? clamp01((CYCLE_MS - elapsed) / (CYCLE_MS - T.fadeOut))
      : 1;

  return (
    <div
      // Holding the cycle while the card owns focus keeps a citation from
      // disappearing mid-read. The reset is deliberately blur-only: pausing on
      // pointer hover would freeze the demo for anyone whose cursor rests here.
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={() => setHeld(false)}
      className="rounded-xl border border-border-lighter bg-background p-6 sm:p-8"
    >
      <p className="font-mono text-xs tracking-[0.14em] text-foreground-lighter uppercase">
        Try asking
      </p>

      <ExchangeMoment
        key={exchange.question}
        exchange={exchange}
        answerProgress={answerProgress}
        typing={typing}
        citationsShown={citationsShown}
        contentOpacity={contentOpacity}
      />

      <p className="mt-5 border-t border-border-lighter pt-4 text-sm leading-relaxed text-foreground-lighter">
        One question across a folder of documents returns one answer, grounded
        in whichever file actually contained it.
      </p>
    </div>
  );
}

export { TryAsking };
