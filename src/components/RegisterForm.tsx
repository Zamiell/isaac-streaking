"use client";

import { register } from "@/lib/actions";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  readonly defaultUsername: string;
}

export function RegisterForm({ defaultUsername }: Props) {
  const [state, action, isPending] = useActionState(register, {});

  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm font-medium">
        Username
        <input
          className="field"
          defaultValue={state.values?.["username"] ?? defaultUsername}
          maxLength={25}
          minLength={2}
          name="username"
          required
        />
      </label>
      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Save username
      </button>
    </form>
  );
}
