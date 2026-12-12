"use client";

import { IconFileText } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useState } from "react";

import { Badge } from "@repo/ui";
import { cn } from "@/lib/cn";
import { enterSpring, fadeTransition } from "./motion";
import { Caret } from "./sweep";

/**
 * Illustrative of the use case, not claims about capability: these are the kind
 * of question someone actually asks a contract, a policy, or a spec — paired
 * with the answer, the passages it came back with, and the phrase inside each
 * passage that carried it.
 */
type Citation = {
  index: number;
  file: string;
  page: number;
  snippet: string;
  hit: string;
};

type Exchange = {
  question: string;
  answer: string;
  citations: [Citation, ...Citation[]];
};

const EXCHANGES = [
  {
    question: "What does the termination clause say?",
    answer:
      "Either party can end it for cause on 30 days' written notice.[1] Only the Customer can exit for convenience — 60 days, fees due to that date.[2]",
    citations: [
      {
        index: 1,
        file: "vendor-agreement.pdf",
        page: 8,
        snippet:
          "8.2 Either party may terminate this Agreement on thirty (30) days' written notice if a material breach remains uncured.",
        hit: "thirty (30) days' written notice",
      },
      {
        index: 2,
        file: "vendor-agreement.pdf",
        page: 9,
        snippet:
          "8.3 The Customer may terminate for convenience on sixty (60) days' written notice, paying all fees accrued to that date.",
        hit: "sixty (60) days' written notice",
      },
    ],
  },
  {
    question: "Which clause covers subcontractors?",
    answer:
      "Section 5.3.[1] A subcontractor needs written approval first, and the Vendor stays liable for their acts.[1] They must also follow the confidentiality terms.[2]",
    citations: [
      {
        index: 1,
        file: "vendor-agreement.pdf",
        page: 14,
        snippet:
          "5.3 The Vendor shall not engage any subcontractor without the Customer's prior written approval, and remains liable for their acts.",
        hit: "without the Customer's prior written approval",
      },
      {
        index: 2,
        file: "vendor-agreement.pdf",
        page: 15,
        snippet:
          "5.4 Any subcontractor engaged under clause 5.3 shall be bound by the confidentiality and security obligations of this Agreement.",
        hit: "bound by the confidentiality and security obligations",
      },
    ],
  },
  {
    question: "Does this cover data processing?",
    answer:
      "Yes.[1] The addendum sits alongside the agreement, names the processor and the data categories, and requires breach notice inside 24 hours.[2]",
    citations: [
      {
        index: 1,
        file: "dpa-2025.pdf",
        page: 2,
        snippet:
          "This Data Processing Addendum forms part of the Agreement and governs all Personal Data processed under it.",
        hit: "governs all Personal Data processed under it",
      },
      {
        index: 2,
        file: "msa-2025.pdf",
        page: 11,
        snippet:
          "11.4 The parties shall comply with the Data Processing Addendum at Schedule 3, which prevails over this section.",
        hit: "prevails over this section",
      },
    ],
  },
  {
    question: "What happens if I pay late?",
    answer:
      "Invoices run Net 30.[1] Overdue amounts accrue 1.5% a month, and the Vendor can pause work after 15 days.[1] Pausing doesn't waive fees already accrued.[2]",
    citations: [
      {
        index: 1,
        file: "invoice-terms.pdf",
        page: 1,
        snippet:
          "Payment is due within thirty (30) days of the invoice date. Overdue amounts accrue interest at 1.5% per month.",
        hit: "accrue interest at 1.5% per month",
      },
      {
        index: 2,
        file: "invoice-terms.pdf",
        page: 2,
        snippet:
          "2.4 Suspension under this section does not relieve the Customer of fees accrued before the suspension date.",
        hit: "does not relieve the Customer of fees accrued",
      },
    ],
  },
] satisfies [Exchange, ...Exchange[]];

const CYCLE_MS = 7800;
const TICK_MS = 40;

const T = {
  answerStart: 1000,
  answerEnd: 3400,
  citations: 3500,
  fadeOut: 7400,
} as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const MARKER = /(\[\d+\])/g;
const MARKER_EXACT = /^\[(\d+)\]$/;

/**
 * The answer streams in as one string, so the citation markers live in the
 * copy itself and are lifted out at render time. They stay buttons: the marker
 * in the sentence and the chip under it open the same passage.
 */
function AnswerText({
  text,
  passageId,
  onOpen,
}: {
  text: string;
  passageId: string;
  onOpen: (index: number) => void;
}) {
  return (
    <>
      {text.split(MARKER).map((part, position) => {
        const marker = MARKER_EXACT.exec(part);
        if (!marker) return part;
        const index = Number(marker[1]);
        return (
          <sup key={`${part}-${position}`} className="ml-px">
            <button
              type="button"
              aria-controls={passageId}
              aria-label={`Show source ${index}`}
              onClick={() => onOpen(index)}
              className="cursor-pointer rounded-[2px] px-[1px] font-mono text-[9px] font-normal text-primary-500 transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-ui)] hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
            >
              [{index}]
            </button>
          </sup>
        );
      })}
    </>
  );
}

/**
 * The passage, split around the phrase that carried the answer. The highlight
 * draws left to right once the sources land, so the match is something the
 * reader watches happen rather than a stripe that was always there.
 */
function Passage({ citation, shown }: { citation: Citation; shown: boolean }) {
  const at = citation.snippet.indexOf(citation.hit);
  const before = at === -1 ? citation.snippet : citation.snippet.slice(0, at);
  const after = at === -1 ? "" : citation.snippet.slice(at + citation.hit.length);

  return (
    <p className="text-xs leading-relaxed text-pretty text-foreground-light">
      <span className="text-foreground-lighter">&ldquo;</span>
      {before}
      {at !== -1 && (
        <motion.span
          className="-mx-0.5 rounded-[2px] px-0.5"
          style={{
            backgroundImage:
              "linear-gradient(var(--color-primary-lighter), var(--color-primary-lighter))",
            backgroundRepeat: "no-repeat",
            backgroundPosition: "0 55%",
          }}
          initial={{ backgroundSize: "0% 1.15em" }}
          animate={{ backgroundSize: shown ? "100% 1.15em" : "0% 1.15em" }}
          transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1], delay: 0.24 }}
        >
          {citation.hit}
        </motion.span>
      )}
      {after}
      <span className="text-foreground-lighter">&rdquo;</span>
    </p>
  );
}

function TryAsking() {
  const reduceMotion = useReducedMotion();
  const passageId = useId();
  // Starts at the answered state so the first paint — including the
  // server-rendered one — shows the question, the answer, and the sources.
  // Beginning at zero would open the fold on an empty card, and a no-JS load
  // would show nothing at all. `open` travels with the step so advancing the
  // cycle always lands on the first source.
  const [step, setStep] = useState<{
    index: number;
    elapsed: number;
    open: number;
  }>({ index: 0, elapsed: T.citations, open: 1 });
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (reduceMotion || held) return;
    const id = setInterval(() => {
      setStep((current) => {
        const next = current.elapsed + TICK_MS;
        return next >= CYCLE_MS
          ? { index: (current.index + 1) % EXCHANGES.length, elapsed: 0, open: 1 }
          : { ...current, elapsed: next };
      });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [reduceMotion, held]);

  const openSource = (index: number) =>
    setStep((current) =>
      current.open === index ? current : { ...current, open: index },
    );

  const exchange = EXCHANGES[step.index] ?? EXCHANGES[0];
  const elapsed = reduceMotion ? T.citations : step.elapsed;

  const answerProgress = reduceMotion
    ? 1
    : clamp01((elapsed - T.answerStart) / (T.answerEnd - T.answerStart));
  const typing =
    !reduceMotion && elapsed >= T.answerStart && elapsed < T.answerEnd;
  const citationsShown = reduceMotion || elapsed >= T.citations;
  const opacity = reduceMotion
    ? 1
    : elapsed > T.fadeOut
      ? clamp01((CYCLE_MS - elapsed) / (CYCLE_MS - T.fadeOut))
      : 1;

  const active =
    exchange.citations.find((citation) => citation.index === step.open) ??
    exchange.citations[0];

  const answerText = exchange.answer.slice(
    0,
    Math.round(answerProgress * exchange.answer.length),
  );

  return (
    <div
      // Holding the cycle while the card owns focus keeps a citation from
      // disappearing mid-read. The reset is deliberately blur-only: pausing on
      // pointer hover would freeze the demo for anyone whose cursor rests here.
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={() => setHeld(false)}
      className="overflow-hidden rounded-xl border border-border-lighter bg-background"
    >
      {/* The document strip. Reuses the product's own readiness pill so the
          card reads as the app rather than an illustration of it — and names
          the file the answer is coming out of. */}
      <div className="flex items-center justify-between gap-3 border-b border-border-lighter px-5 py-2.5 sm:px-7">
        <p className="shrink-0 font-mono text-xs tracking-[0.14em] text-foreground-lighter uppercase">
          Try asking
        </p>
        <div className="flex min-w-0 items-center gap-1.5">
          <IconFileText
            aria-hidden
            size={13}
            stroke={1.5}
            className="shrink-0 text-foreground-lighter"
          />
          <span
            key={active.file}
            className="truncate text-xxs text-foreground-lighter"
          >
            {active.file}
          </span>
          <Badge variant="success">Ready</Badge>
        </div>
      </div>

      <div className="p-5 sm:p-7">
        {/* Keyed per exchange so the question, the passage selection, the
            entrance animations, and the highlight all reset on the same beat. */}
        <div key={exchange.question}>
          <div className="flex min-h-[4.5rem] items-start">
            {/* Enter-only, deliberately. `AnimatePresence mode="wait"` holds the
                new child back until the exit animation reports done, so a
                stalled rAF (backgrounded tab) freezes the text on one question
                forever. Keying alone remounts and replays the entrance, which
                reads the same at this duration. */}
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

          <motion.div animate={{ opacity }}>
            {/* Reserved height, deliberately. The answer streams in token by
                token, so a min-height lets the card grow as it types and shoves
                the fold around; the text is written to fit this box instead. */}
            <div
              data-answer-box
              className="mt-3 flex h-[6rem] items-start overflow-hidden sm:h-[4.5rem]"
            >
              <p
                data-answer-text
                className="text-pretty text-sm leading-relaxed text-foreground-light"
              >
                <AnswerText
                  text={answerText}
                  passageId={passageId}
                  onOpen={openSource}
                />
                {typing && <Caret className="bg-foreground-light" />}
              </p>
            </div>

            {/* Citations keep the product's chrome — [n], filename, page — so
                the card reads as the app rather than an illustration of it. */}
            <div
              role="group"
              aria-label="Sources"
              className="mt-1 flex min-h-[3.25rem] flex-col items-start gap-1.5"
            >
              {exchange.citations.map((citation) => {
                const isOpen = citation.index === active.index;
                return (
                  <motion.button
                    key={`${citation.file}-${citation.index}`}
                    type="button"
                    aria-pressed={isOpen}
                    aria-controls={passageId}
                    aria-hidden={!citationsShown}
                    tabIndex={citationsShown ? 0 : -1}
                    onClick={() => openSource(citation.index)}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: citationsShown ? 1 : 0,
                      y: citationsShown ? 0 : 6,
                    }}
                    transition={{
                      ...enterSpring,
                      delay: citationsShown ? citation.index * 0.07 : 0,
                    }}
                    className={cn(
                      "inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-xxs transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-ui)] focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none",
                      isOpen
                        ? "border-primary/40 bg-primary-lighter text-foreground"
                        : "border-border-lighter bg-background text-foreground-light hover:bg-foreground-lighter/10 hover:text-foreground",
                    )}
                  >
                    <span className="shrink-0 font-medium tabular-nums">
                      [{citation.index}]
                    </span>
                    <span className="truncate">{citation.file}</span>
                    <span
                      className={cn(
                        "shrink-0",
                        isOpen
                          ? "text-foreground-light"
                          : "text-foreground-lighter",
                      )}
                    >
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
              key={`${active.index}-${active.file}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: citationsShown ? 1 : 0, y: 0 }}
              transition={fadeTransition}
              className="mt-3 flex min-h-[5.25rem] gap-3 overflow-hidden border-t border-border-lighter pt-3 sm:min-h-[3.25rem]"
            >
              <span className="shrink-0 pt-px text-right font-mono text-[10px] leading-relaxed tabular-nums text-foreground-lighter">
                p.{active.page}
              </span>
              <Passage citation={active} shown={citationsShown} />
            </motion.div>
          </motion.div>
        </div>

        <p className="mt-5 border-t border-border-lighter pt-4 text-sm leading-relaxed text-foreground-lighter">
          One question across a folder of documents returns one answer, grounded
          in whichever file actually contained it.
        </p>
      </div>
    </div>
  );
}

export { TryAsking };
