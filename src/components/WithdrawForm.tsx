"use client";

import { withdraw } from "@/lib/actions";

interface Props {
  readonly submissionId: number;
}

export function WithdrawForm({ submissionId }: Props) {
  return (
    <form
      action={withdraw}
      onSubmit={(event) => {
        // eslint-disable-next-line no-alert
        if (!globalThis.confirm("Delete this submission and its runs?")) {
          event.preventDefault();
        }
      }}
    >
      <input name="submissionId" type="hidden" value={submissionId} />
      <button className="text-button" type="submit">
        Withdraw
      </button>
    </form>
  );
}
