const FOLLOW_UP_PATTERN =
  /^(more|and|so|then|also|why|ok|okay|it|that|this|them)\b|^(tell me more|describe|explain|go on|continue|elaborate|expand|details?)\b/i;

const SMALL_TALK_PATTERNS = [
  /^(hi+|hey+|hello+|yo|sup)( there)?( how are (you|u|ya)( doing)?( today| tonight)?)?$/,
  /^good (morning|afternoon|evening|night)( how are (you|u|ya))?$/,
  /^(how are (you|u|ya)|how's it going|how is it going|how are things|how have you been|what's up|whats up|how do you do)( doing)?( today| tonight)?$/,
  /^(nice|pleased|good) to (meet|see) you$/,
  /^(thanks|thank you|thx|ty|cheers)( a lot| so much| very much)?$/,
  /^(bye|goodbye|good bye|see you|see ya|take care|later)$/,
  /^(who are you|what are you|what can you do|what do you do)$/,
  /^(ok|okay|cool|great|nice|got it|sounds good|perfect)$/,
];

const MAX_SMALL_TALK_LENGTH = 120;

export const isShortFollowUp = (message: string) =>
  FOLLOW_UP_PATTERN.test(message.trim());

export const isSmallTalk = (message: string) => {
  const normalized = message
    .toLowerCase()
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/[!.?,;:~…]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized || normalized.length > MAX_SMALL_TALK_LENGTH) return false;

  return SMALL_TALK_PATTERNS.some((pattern) => pattern.test(normalized));
};
