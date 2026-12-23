/** The longest streak so far is 4822 wins. */
const MAX_LENGTH = 99_999;

const VIDEO_DOMAINS = ["twitch.tv", "youtube.com", "youtu.be"] as const;

/** For example: "/Zamiell" */
const TWITCH_CHANNEL_REGEX = /^\/(?<name>\w{3,25})(?:\/(?:about|videos))?\/?$/v;

/** For example: "/@Zamiell" or "/channel/UC123" */
const YOUTUBE_CHANNEL_REGEX =
  /^(?<path>\/(?:@[^\/]+|(?:c|channel|user)\/[^\/]+))(?:\/|$)/v;

/** These look like the name of a Twitch channel. */
const TWITCH_PAGES: ReadonlySet<string> = new Set([
  "directory",
  "downloads",
  "settings",
  "videos",
]);

/** What a player typed in the form. */
interface RawSubmission {
  readonly channelUrl: string;
  readonly clipUrl: string;
  readonly comment: string;
  readonly length: string;
  readonly status: "alive" | "over";
}

export interface SubmissionInput {
  readonly channelUrl: string;
  readonly clipUrl: string | null;
  readonly comment: string | null;
  readonly endsStreak: boolean;

  /** The total amount of wins in the streak, not only the new ones. */
  readonly length: number;
}

type ParseResult =
  | { readonly input: SubmissionInput; readonly error?: undefined }
  | { readonly error: string; readonly input?: undefined };

export function parseSubmission(raw: RawSubmission): ParseResult {
  const channelUrl = parseChannelUrl(raw.channelUrl);
  if (channelUrl === undefined) {
    return {
      error:
        "The channel must be a link to a Twitch or YouTube channel, not to a video.",
    };
  }

  const lengthText = raw.length.trim();
  const length = /^\d+$/v.test(lengthText) ? Number(lengthText) : 0;
  if (length < 1 || length > MAX_LENGTH) {
    return {
      error: `The streak must be a whole number from 1 to ${MAX_LENGTH}.`,
    };
  }

  const endsStreak = raw.status === "over";
  const clipUrl = parseUrl(raw.clipUrl);
  if (raw.clipUrl.trim() === "") {
    if (endsStreak) {
      return { error: "You must add a clip of how the streak ended." };
    }
  } else if (clipUrl === undefined || !isVideoSite(clipUrl)) {
    return { error: "The clip must be a link to Twitch or YouTube." };
  }

  const comment = raw.comment.trim();
  return {
    input: {
      channelUrl,
      clipUrl: clipUrl?.href ?? null,
      comment: comment === "" ? null : comment,
      endsStreak,
      length,
    },
  };
}

/** Players often leave out the "https://" part. */
function parseUrl(text: string): URL | undefined {
  const trimmed = text.trim();
  if (trimmed === "") {
    return undefined;
  }

  const value = /^[a-z]+:/iv.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!URL.canParse(value)) {
    return undefined;
  }

  const url = new URL(value);
  if (url.protocol === "http:") {
    url.protocol = "https:";
  }

  return url.protocol === "https:" ? url : undefined;
}

function isOnDomain({ hostname }: URL, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function isVideoSite(url: URL): boolean {
  return VIDEO_DOMAINS.some((domain) => isOnDomain(url, domain));
}

/** Returns the link in a consistent format, or undefined if it is not a link to a channel. */
function parseChannelUrl(text: string): string | undefined {
  const url = parseUrl(text);
  if (url === undefined) {
    return undefined;
  }

  if (isOnDomain(url, "twitch.tv")) {
    const name = TWITCH_CHANNEL_REGEX.exec(url.pathname)?.groups?.["name"];
    return name === undefined || TWITCH_PAGES.has(name.toLowerCase())
      ? undefined
      : `https://www.twitch.tv/${name}`;
  }

  if (isOnDomain(url, "youtube.com")) {
    const path = YOUTUBE_CHANNEL_REGEX.exec(url.pathname)?.groups?.["path"];
    return path === undefined ? undefined : `https://www.youtube.com${path}`;
  }

  return undefined;
}
