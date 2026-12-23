import { formatTimeAgo } from "@/lib/format";
import { expect, it } from "vitest";

const NOW = new Date("2026-01-31T12:00:00Z");

it.each([
  ["2026-01-31T11:59:30Z", "just now"],
  ["2026-01-31T11:59:00Z", "1 minute ago"],
  ["2026-01-31T10:01:00Z", "1 hour ago"],
  ["2026-01-30T12:01:00Z", "23 hours ago"],
  ["2026-01-29T12:00:00Z", "2 days ago"],
])("formats %s", (date, expected) => {
  expect(formatTimeAgo(new Date(date), NOW)).toBe(expected);
});
