"use client";

import { link } from "@/lib/actions";
import type { UnlinkedPlayer } from "@/lib/importedStreaks";
import { useActionState } from "react";
import { FormError } from "./FormError";
import { PlayerOptions } from "./PlayerOptions";

interface Props {
  readonly players: readonly UnlinkedPlayer[];
}

export function LinkPlayerForm({ players }: Props) {
  const [state, action, isPending] = useActionState(link, {});
  const { values } = state;

  return (
    <form action={action} className="space-y-4">
      <label className="block font-medium">
        Player on the leaderboards
        <select
          className="field"
          defaultValue={values?.["profileUrl"] ?? ""}
          // Without the key, React resets the element to the first option after an action.
          key={values?.["profileUrl"]}
          name="profileUrl"
          required
        >
          <option disabled value="">
            Pick a player
          </option>
          <PlayerOptions players={players} />
        </select>
      </label>
      <label className="block font-medium">
        Username on this website
        <input
          className="field"
          defaultValue={values?.["username"]}
          name="username"
          required
        />
      </label>
      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Link player
      </button>
    </form>
  );
}
