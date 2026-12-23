"use client";

import { review } from "@/lib/actions";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  readonly submissionId: number;
}

export function ReviewForm({ submissionId }: Props) {
  const [state, action, isPending] = useActionState(review, {});

  return (
    <form action={action} className="mt-4 space-y-3">
      <input name="submissionId" type="hidden" value={submissionId} />
      <label className="block text-sm font-medium">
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
          className="button bg-red-700 hover:bg-red-800"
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
