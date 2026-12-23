"use client";

import { revoke } from "@/lib/actions";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  readonly streakId: number;
}

export function RevokeForm({ streakId }: Props) {
  const [state, action, isPending] = useActionState(revoke, {});

  return (
    <form action={action} className="mt-3 space-y-3">
      <input name="streakId" type="hidden" value={streakId} />
      <label className="block text-sm font-medium">
        Reason (shown to the player)
        <input
          className="field"
          defaultValue={state.values?.["note"]}
          maxLength={500}
          name="note"
          required
        />
      </label>
      <FormError error={state.error} />
      <button
        className="button bg-red-700 hover:bg-red-800"
        disabled={isPending}
        type="submit"
      >
        Revoke the entire streak
      </button>
    </form>
  );
}
