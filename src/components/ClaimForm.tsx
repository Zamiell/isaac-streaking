"use client";

import { claim } from "@/lib/actions";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  readonly submissionId: number;

  /** Whether another moderator has already claimed the submission. */
  readonly isTakeover: boolean;
}

export function ClaimForm({ submissionId, isTakeover }: Props) {
  const [state, action, isPending] = useActionState(claim, {});

  return (
    <form action={action}>
      <input name="submissionId" type="hidden" value={submissionId} />
      <button
        className="cursor-pointer text-sm font-medium text-indigo-600 hover:text-indigo-800 disabled:cursor-wait disabled:opacity-60"
        disabled={isPending}
        name="isTakeover"
        type="submit"
        value={String(isTakeover)}
      >
        {isTakeover ? "Take over" : "Claim"}
      </button>
      <FormError error={state.error} />
    </form>
  );
}
