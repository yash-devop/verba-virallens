const UNTITLED_TITLES = new Set(["", "Untitled chat", "Default Chat"]);
const MAX_TITLE_LENGTH = 60;
const FALLBACK_TITLE_WORDS = 8;

const trimToLength = (value: string, max: number) => {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
};

export const normalizeGeneratedTitle = (raw: string) =>
  trimToLength(
    raw
      .replace(/\s+/g, " ")
      .replace(/^["'`\s]+|["'`\s]+$/g, "")
      .replace(/[.!?:;,]+$/, "")
      .trim(),
    MAX_TITLE_LENGTH,
  );

export const buildFallbackTitle = (question: string) => {
  const words = question.trim().split(/\s+/).slice(0, FALLBACK_TITLE_WORDS);
  return normalizeGeneratedTitle(words.join(" "));
};

export const isPlaceholderTitle = (title: string) =>
  UNTITLED_TITLES.has(title.trim());
