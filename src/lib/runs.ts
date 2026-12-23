/** Long streaks can be split up into multiple submissions. */
const MAX_RUNS_PER_SUBMISSION = 500;

/** Isaac seeds do not use I, O, U, or 5, since they are easily confused with other characters. */
const SEED_REGEX = /^[0-46-9A-HJ-NP-TV-Z]{8}$/v;

const VOD_DOMAINS = ["twitch.tv", "youtube.com", "youtu.be"] as const;

export interface RunInput {
  readonly seed: string;
  readonly vodUrl: string;
}

type ParseResult =
  | { readonly runs: readonly RunInput[]; readonly error?: undefined }
  | { readonly error: string };

/** Parses text with one run per line, where each line is a seed followed by a VOD link. */
export function parseRuns(text: string): ParseResult {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

  if (lines.length > MAX_RUNS_PER_SUBMISSION) {
    return {
      error: `You can only submit ${MAX_RUNS_PER_SUBMISSION} runs at a time.`,
    };
  }

  const runs: RunInput[] = [];
  const seeds = new Set<string>();

  for (const [i, line] of lines.entries()) {
    const prefix = `Run ${i + 1}:`;
    const parts = line.split(/\s+/v);
    const vodUrl = parts.pop() ?? "";
    const seed = parts.join("").toUpperCase();

    if (!SEED_REGEX.test(seed)) {
      return {
        error: `${prefix} expected an 8 character seed followed by a VOD link.`,
      };
    }

    if (seeds.has(seed)) {
      return { error: `${prefix} the seed ${seed} is listed twice.` };
    }

    if (!isVodUrl(vodUrl)) {
      return {
        error: `${prefix} the VOD must be an https link to Twitch or YouTube.`,
      };
    }

    seeds.add(seed);
    runs.push({
      seed,
      vodUrl,
    });
  }

  return { runs };
}

function isVodUrl(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }

  const { hostname, protocol } = new URL(value);
  return (
    protocol === "https:" &&
    VOD_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    )
  );
}

/** Formats a seed in the same way that the game does. */
export function formatSeed(seed: string): string {
  return `${seed.slice(0, 4)} ${seed.slice(4)}`;
}
