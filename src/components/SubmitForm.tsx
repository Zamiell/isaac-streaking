"use client";

import { submit } from "@/lib/actions";
import { CATEGORIES } from "@/lib/categories";
import { useActionState } from "react";
import { FormError } from "./FormError";

export function SubmitForm() {
  const [state, action, isPending] = useActionState(submit, {});
  const { values } = state;

  return (
    <form action={action} className="space-y-6">
      <label className="block text-sm font-medium">
        Category
        <select
          className="field"
          defaultValue={values?.["category"]}
          // Without the key, React resets the element to the first option after an action.
          key={values?.["category"]}
          name="category"
        >
          {CATEGORIES.map(({ slug, character, goal }) => (
            <option key={slug} value={slug}>
              {character} ({goal})
            </option>
          ))}
        </select>
      </label>

      <div>
        <label className="block text-sm font-medium" htmlFor="runs">
          Wins
        </label>
        <p className="text-sm text-gray-600" id="runs-help">
          One win per line, oldest first: the seed, then the link to the VOD.
        </p>
        <textarea
          aria-describedby="runs-help"
          className="field font-mono text-sm"
          defaultValue={values?.["runs"]}
          id="runs"
          name="runs"
          placeholder="ABCD EFGH https://www.twitch.tv/videos/123456789?t=1h2m3s"
          rows={10}
        />
      </div>

      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          defaultChecked={values?.["endsStreak"] === "on"}
          name="endsStreak"
          type="checkbox"
        />
        I lost the run after these, so this streak is over.
      </label>

      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Submit for review
      </button>
    </form>
  );
}
