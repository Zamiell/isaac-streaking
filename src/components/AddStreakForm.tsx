"use client";

import { add } from "@/lib/actions";
import { CATEGORIES } from "@/lib/categories";
import { STATUS_TEXT } from "@/lib/format";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  /** The category that is selected at first. */
  readonly category: string | undefined;
}

export function AddStreakForm({ category }: Props) {
  const [state, action, isPending] = useActionState(add, {});
  const { values } = state;

  // Without the keys, React resets the "select" elements to the first option after an action.
  return (
    <form action={action} className="space-y-6">
      <label className="block font-medium">
        Category
        <select
          className="field"
          defaultValue={values?.["category"] ?? category}
          key={`category-${values?.["category"]}`}
          name="category"
        >
          {CATEGORIES.map(({ slug, name }) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <label className="block font-medium">
        Name of the player
        <input
          className="field"
          defaultValue={values?.["playerName"]}
          maxLength={50}
          name="playerName"
          required
        />
      </label>

      <label className="block font-medium">
        Link to their Twitch or YouTube channel
        <input
          className="field"
          defaultValue={values?.["channelUrl"]}
          maxLength={200}
          name="channelUrl"
          placeholder="https://www.twitch.tv/their_name"
          required
        />
      </label>

      <label className="block font-medium">
        Wins in the streak
        <input
          className="field"
          defaultValue={values?.["length"]}
          inputMode="numeric"
          name="length"
          required
        />
      </label>

      <label className="block font-medium">
        Status
        <select
          className="field"
          defaultValue={values?.["status"]}
          key={`status-${values?.["status"]}`}
          name="status"
        >
          {Object.entries(STATUS_TEXT).map(([status, text]) => (
            <option key={status} value={status}>
              {text}
            </option>
          ))}
        </select>
      </label>

      <label className="block font-medium">
        Link to a clip (optional)
        <input
          className="field"
          defaultValue={values?.["clipUrl"]}
          maxLength={500}
          name="clipUrl"
        />
      </label>

      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Add streak
      </button>
    </form>
  );
}
