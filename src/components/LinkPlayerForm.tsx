"use client";

import { link } from "@/lib/actions";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  readonly players: ReadonlyArray<{
    readonly playerName: string;
    readonly profileUrl: string;
  }>;
}

export function LinkPlayerForm({ players }: Props) {
  const [state, action, isPending] = useActionState(link, {});
  const { values } = state;

  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-medium">
        Player in the spreadsheet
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
          {players.map(({ playerName, profileUrl }) => (
            <option key={profileUrl} value={profileUrl}>
              {playerName} ({profileUrl.replace(/^https:\/\/(?:w{3}\.)?/v, "")})
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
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
