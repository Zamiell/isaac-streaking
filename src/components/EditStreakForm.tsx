"use client";

import { edit } from "@/lib/actions";
import type { EditableStreak } from "@/lib/editStreak";
import { STATUS_TEXT } from "@/lib/format";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  readonly streak: EditableStreak;
}

export function EditStreakForm({ streak }: Props) {
  const [state, action, isPending] = useActionState(edit, {});
  const { values } = state;
  const status = values?.["status"] ?? streak.status;

  return (
    <form action={action} className="space-y-6">
      <input name="id" type="hidden" value={streak.id} />
      <label className="block font-medium">
        Wins in the streak
        <input
          className="field"
          defaultValue={values?.["length"] ?? streak.length}
          inputMode="numeric"
          name="length"
          required
        />
      </label>

      <label className="block font-medium">
        Status
        <select
          className="field"
          defaultValue={status}
          // Without the key, React resets the element to the first option after an action.
          key={status}
          name="status"
        >
          {Object.entries(STATUS_TEXT).map(([option, text]) => (
            <option key={option} value={option}>
              {text}
            </option>
          ))}
        </select>
      </label>

      <label className="block font-medium">
        Link to a clip (optional)
        <input
          className="field"
          defaultValue={values?.["clipUrl"] ?? streak.clipUrl ?? ""}
          maxLength={500}
          name="clipUrl"
        />
      </label>

      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Save changes
      </button>
    </form>
  );
}
