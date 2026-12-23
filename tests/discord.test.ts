import { notifyClaim, notifyReview, notifySubmission } from "@/lib/discord";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const WEBHOOK_URL = "https://discord.com/api/webhooks/1/token";
const SUBMISSION = {
  category: "eden",
  endsStreak: true,
  length: 3,
  username: "Old_Player",
} as const;

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockReturnValue();
  vi.stubEnv("DISCORD_REVIEW_WEBHOOK_URL", WEBHOOK_URL);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("describes the submission without pinging anyone", async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  await notifySubmission(SUBMISSION);

  expect(fetchMock).toHaveBeenCalledOnce();
  const [url, options] = fetchMock.mock.calls[0] ?? [];
  expect(url).toBe(WEBHOOK_URL);
  expect(options?.body).toContain('"allowed_mentions":{"parse":[]}');
  expect(options?.body).toContain("Eden - Chest: 3 wins, streak over.");
  expect(options?.body).toContain(String.raw`Old\\_Player`);
  expect(console.error).not.toHaveBeenCalled();
});

it("describes a claim", async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  await notifyClaim("Bob", SUBMISSION);
  const [, options] = fetchMock.mock.calls[0] ?? [];
  expect(options?.body).toContain("**Bob** is now [reviewing]");
  expect(options?.body).toContain("Eden - Chest: 3 wins, streak over.");
});

it.each([
  [true, "approved"],
  [false, "rejected"],
])("describes a review (approved: %s)", async (isApproved, verb) => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  await notifyReview("Bob", isApproved, SUBMISSION);
  const [, options] = fetchMock.mock.calls[0] ?? [];
  expect(options?.body).toContain(`**Bob** ${verb} the submission from`);
  expect(options?.body).toContain("Eden - Chest: 3 wins, streak over.");
});

it("does nothing without a webhook", async () => {
  vi.stubEnv("DISCORD_REVIEW_WEBHOOK_URL", "");
  await notifySubmission(SUBMISSION);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("does not throw when Discord is not working", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
  await notifySubmission(SUBMISSION);
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  await notifySubmission(SUBMISSION);
  expect(console.error).toHaveBeenCalledTimes(2);
});
