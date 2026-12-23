/** The longest streak so far is 4822 wins. */
const MAX_LENGTH = 99_999;

export const CHANNEL_ERROR =
  "The channel must be a link to a Twitch or YouTube channel, not to a video.";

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
    return { error: CHANNEL_ERROR };
  }

  const { error: lengthError, length } = parseLength(raw.length);
  if (lengthError !== undefined) {
    return { error: lengthError };
  }

  const { error: clipError, clipUrl } = parseClipUrl(raw.clipUrl);
  if (clipError !== undefined) {
    return { error: clipError };
  }

  const endsStreak = raw.status === "over";
  if (endsStreak && clipUrl === null) {
    return { error: "You must add a clip of how the streak ended." };
  }

  const comment = raw.comment.trim();
  return {
    input: {
      channelUrl,
      clipUrl,
      comment: comment === "" ? null : comment,
      endsStreak,
      length,
    },
  };
}

type LengthResult =
  | { readonly length: number; readonly error?: undefined }
  | { readonly error: string; readonly length?: undefined };

export function parseLength(text: string): LengthResult {
  const trimmed = text.trim();
  const length = /^\d+$/v.test(trimmed) ? Number(trimmed) : 0;
  return length < 1 || length > MAX_LENGTH
    ? { error: `The streak must be a whole number from 1 to ${MAX_LENGTH}.` }
    : { length };
}

type ClipResult =
  | { readonly clipUrl: string | null; readonly error?: undefined }
  | { readonly error: string; readonly clipUrl?: undefined };

/** The clip is null if there is no text. */
export function parseClipUrl(text: string): ClipResult {
  if (text.trim() === "") {
    return { clipUrl: null };
  }

  const url = parseUrl(text);
  return url === undefined || !isVideoSite(url)
    ? { error: "The clip must be a link to Twitch or YouTube." }
    : { clipUrl: url.href };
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
export function parseChannelUrl(text: string): string | undefined {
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
