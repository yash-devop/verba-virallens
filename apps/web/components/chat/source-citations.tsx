"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Citation } from "@/lib/query/api/messages";

interface SourceCitationsProps {
  citations: Citation[];
}

export function SourceCitations({ citations }: SourceCitationsProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (citations.length === 0) return null;

  const active = citations.find((c) => c.index === activeIndex) ?? null;

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {citations.map((citation) => {
          const isActive = citation.index === activeIndex;
          return (
            <button
              key={`${citation.documentId}-${citation.index}`}
              type="button"
              aria-expanded={isActive}
              onClick={() =>
                setActiveIndex((current) =>
                  current === citation.index ? null : citation.index,
                )
              }
              className={cn(
                "inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors",
                isActive
                  ? "border-primary/50 bg-primary/10 text-foreground"
                  : "border-border-lighter bg-foreground-lighter/5 text-foreground-light hover:bg-foreground-lighter/15 hover:text-foreground",
              )}
            >
              <span className="shrink-0 font-medium">[{citation.index}]</span>
              <span className="truncate">{citation.originalName}</span>
              <span className="shrink-0 text-foreground-lighter">
                · v{citation.version}
                {citation.pageNumber ? ` · p. ${citation.pageNumber}` : ""}
              </span>
            </button>
          );
        })}
      </div>

      {active && (
        <blockquote className="rounded-md border-l-2 border-primary/40 bg-foreground-lighter/5 px-3 py-2">
          <p className="mb-1 text-[10px] uppercase tracking-wide text-foreground-lighter">
            [{active.index}] {active.originalName} · v{active.version}
            {active.pageNumber ? ` · p. ${active.pageNumber}` : ""}
          </p>
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground-light">
            {active.snippet}
          </p>
        </blockquote>
      )}
    </div>
  );
}
