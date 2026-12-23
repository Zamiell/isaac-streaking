import { parseRuns } from "@/lib/runs";
import { describe, expect, it } from "vitest";

const VOD = "https://www.twitch.tv/videos/123";

describe("parseRuns", () => {
  it("accepts seeds with or without a space, in any case", () => {
    expect(
      parseRuns(`ABCD EFGH ${VOD}\r\n\n  zzzz9999   https://youtu.be/abc \n`),
    ).toEqual({
      runs: [
        {
          seed: "ABCDEFGH",
          vodUrl: VOD,
        },
        {
          seed: "ZZZZ9999",
          vodUrl: "https://youtu.be/abc",
        },
      ],
    });
  });

  it("accepts empty text", () => {
    expect(parseRuns(" \n")).toEqual({ runs: [] });
  });

  it.each([
    ["a missing seed", VOD],
    ["a missing VOD", "ABCD EFGH"],
    ["a short seed", `ABCD EFG ${VOD}`],
    ["letters that seeds do not use", `ABCD EFGO ${VOD}`],
    ["a duplicate seed", `ABCD EFGH ${VOD}\nABCDEFGH ${VOD}`],
    ["other websites", "ABCD EFGH https://example.com/twitch.tv"],
    ["look-alike domains", "ABCD EFGH https://eviltwitch.tv/videos/1"],
    ["other protocols", "ABCD EFGH javascript://twitch.tv/%0Aalert(1)"],
  ])("rejects %s", (_name, text) => {
    expect(parseRuns(text).error).toBeTypeOf("string");
  });

  it("limits the number of runs", () => {
    expect(parseRuns("x\n".repeat(501)).error).toContain("500");
  });
});
