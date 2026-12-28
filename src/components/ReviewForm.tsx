"use client";

import { review } from "@/lib/actions";
import type { UnlinkedPlayer } from "@/lib/importedStreaks";
import { useActionState } from "react";
import { FormError } from "./FormError";
import { PlayerOptions } from "./PlayerOptions";

interface Props {
  readonly submissionId: number;

  /** Who the submission could be from. Empty if the account is already linked to a player. */
  readonly players: readonly UnlinkedPlayer[];

  /** The player that is selected at first. */
  readonly matchingPlayer: UnlinkedPlayer | undefined;
}

export function ReviewForm({ submissionId, players, matchingPlayer }: Props) {
  const [state, action, isPending] = useActionState(review, {});
  const profileUrl =
    state.values?.["profileUrl"] ?? matchingPlayer?.profileUrl ?? "";

  return (
    <form action={action} className="mt-4 space-y-3">
      <input name="submissionId" type="hidden" value={submissionId} />
      {players.length === 0 ? (
        <input name="profileUrl" type="hidden" value="" />
      ) : (
        <div>
          <label
            className="block font-medium"
            htmlFor={`player-${submissionId}`}
          >
            Existing player on the leaderboards
          </label>
          <p className="text-faded" id={`player-help-${submissionId}`}>
            {matchingPlayer !== undefined
              && "This might be the same person, so check that they own the channel. "}
            If you approve this, the old streaks of the player are linked to
            this account, so that they are not listed twice.
          </p>
          <select
            aria-describedby={`player-help-${submissionId}`}
            className="field"
            defaultValue={profileUrl}
            id={`player-${submissionId}`}
            // Without the key, React resets the element to the first option after an action.
            key={profileUrl}
            name="profileUrl"
          >
            <option value="">None (this is a new player)</option>
            <PlayerOptions players={players} />
          </select>
        </div>
      )}
      <label className="block font-medium">
        Note to the player (required when rejecting)
        <input
          className="field"
          defaultValue={state.values?.["note"]}
          maxLength={500}
          name="note"
        />
      </label>
      <FormError error={state.error} />
      <div className="flex gap-3">
        <button
          className="button"
          disabled={isPending}
          name="decision"
          type="submit"
          value="approve"
        >
          Approve
        </button>
        <button
          className="button button-secondary"
          disabled={isPending}
          name="decision"
          type="submit"
          value="reject"
        >
          Reject
        </button>
      </div>
    </form>
  );
}
