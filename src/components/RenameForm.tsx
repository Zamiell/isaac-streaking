"use client";

import { rename } from "@/lib/actions";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  /** One of the streaks of the player. */
  readonly streakId: string;
  readonly name: string;
}

export function RenameForm({ streakId, name }: Props) {
  const [state, action, isPending] = useActionState(rename, {});

  return (
    <form action={action} className="space-y-6">
      <input name="id" type="hidden" value={streakId} />
      <label className="block font-medium">
        Name on the leaderboards
        <input
          className="field"
          defaultValue={state.values?.["name"] ?? name}
          maxLength={50}
          name="name"
          required
        />
      </label>
      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Change name
      </button>
    </form>
  );
}
