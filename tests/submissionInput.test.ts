import { parseSubmission } from "@/lib/submissionInput";
import { describe, expect, it } from "vitest";

const RAW = {
  channelUrl: "https://www.twitch.tv/alice",
  clipUrl: "",
  comment: "",
  length: "12",
  status: "alive",
} as const;

describe("parseSubmission", () => {
  it("accepts a streak that is alive", () => {
    expect(
      parseSubmission({
        ...RAW,
        comment: " hi ",
      }).input,
    ).toEqual({
      channelUrl: "https://www.twitch.tv/alice",
      clipUrl: null,
      comment: "hi",
      endsStreak: false,
      length: 12,
    });
  });

  it("needs a clip when the streak is over", () => {
    expect(
      parseSubmission({
        ...RAW,
        status: "over",
      }).error,
    ).toContain("clip");
    const clipUrl = "https://clips.twitch.tv/Rip";
    expect(
      parseSubmission({
        ...RAW,
        clipUrl,
        status: "over",
      }).input,
    ).toMatchObject({
      clipUrl,
      endsStreak: true,
    });
  });

  it.each([
    ["twitch.tv/alice", "https://www.twitch.tv/alice"],
    ["https://m.twitch.tv/alice/videos?x=1", "https://www.twitch.tv/alice"],
    ["https://youtube.com/@alice/streams", "https://www.youtube.com/@alice"],
    ["youtube.com/channel/UC1", "https://www.youtube.com/channel/UC1"],
  ])("accepts the channel %s", (channelUrl, expected) => {
    expect(
      parseSubmission({
        ...RAW,
        channelUrl,
      }).input?.channelUrl,
    ).toBe(expected);
  });

  it.each([
    "",
    "alice",
    "https://www.twitch.tv/",
    "https://www.twitch.tv/videos/123",
    "https://www.youtube.com/watch?v=abc",
    "https://example.com/twitch.tv",
    "https://eviltwitch.tv/alice",
    "ftp://www.twitch.tv/alice",
  ])("rejects the channel %j", (channelUrl) => {
    expect(
      parseSubmission({
        ...RAW,
        channelUrl,
      }).error,
    ).toContain("channel");
  });

  it.each(["https://example.com/clip", "data:text/html,twitch.tv", "rip"])(
    "rejects the clip %j",
    (clipUrl) => {
      expect(
        parseSubmission({
          ...RAW,
          clipUrl,
        }).error,
      ).toContain("clip");
    },
  );

  it.each(["", "0", "-1", "1.5", "1e3", "50-1", "100000"])(
    "rejects the length %j",
    (length) => {
      expect(
        parseSubmission({
          ...RAW,
          length,
        }).error,
      ).toContain("number");
    },
  );
});
