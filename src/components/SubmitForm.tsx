"use client";

import { submit } from "@/lib/actions";
import { CATEGORIES } from "@/lib/categories";
import { useActionState } from "react";
import { FormError } from "./FormError";

interface Props {
  /** The channel that the player used last time. */
  readonly channelUrl: string | undefined;
  readonly username: string;
}

export function SubmitForm({ channelUrl, username }: Props) {
  const [state, action, isPending] = useActionState(submit, {});
  const { values } = state;

  // Without the keys, React resets the "select" elements to the first option after an action.
  return (
    <form action={action} className="space-y-6">
      <label className="block font-medium">
        Category
        <select
          className="field"
          defaultValue={values?.["category"]}
          key={`category-${values?.["category"]}`}
          name="category"
        >
          {CATEGORIES.map(({ slug, name }) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <div>
        <label className="block font-medium" htmlFor="leaderboardName">
          Name on the leaderboard
        </label>
        <p className="text-faded" id="name-help">
          For example, your Twitch or YouTube name. If you change it, the new
          name is used for all of your streaks after a moderator approves this.
        </p>
        <input
          aria-describedby="name-help"
          className="field"
          defaultValue={values?.["leaderboardName"] ?? username}
          id="leaderboardName"
          maxLength={25}
          minLength={2}
          name="leaderboardName"
          required
        />
      </div>

      <label className="block font-medium">
        Link to your Twitch or YouTube channel
        <input
          className="field"
          defaultValue={values?.["channelUrl"] ?? channelUrl}
          maxLength={200}
          name="channelUrl"
          placeholder="https://www.twitch.tv/your_name"
          required
        />
      </label>

      <div>
        <label className="block font-medium" htmlFor="length">
          Wins in your streak
        </label>
        <p className="text-faded" id="length-help">
          The total for the whole streak, not only the new wins.
        </p>
        <input
          aria-describedby="length-help"
          className="field"
          defaultValue={values?.["length"]}
          id="length"
          inputMode="numeric"
          name="length"
          required
        />
      </div>

      <label className="block font-medium">
        Status
        <select
          className="field"
          defaultValue={values?.["status"]}
          key={`status-${values?.["status"]}`}
          name="status"
        >
          <option value="alive">Alive</option>
          <option value="over">Over</option>
        </select>
      </label>

      <div>
        <label className="block font-medium" htmlFor="clipUrl">
          Link to a clip
        </label>
        <p className="text-faded" id="clip-help">
          Required if the streak is over, to show how it ended.
        </p>
        <input
          aria-describedby="clip-help"
          className="field"
          defaultValue={values?.["clipUrl"]}
          id="clipUrl"
          maxLength={200}
          name="clipUrl"
          placeholder="https://clips.twitch.tv/..."
        />
      </div>

      <label className="block font-medium">
        Comment (optional)
        <textarea
          className="field"
          defaultValue={values?.["comment"]}
          maxLength={500}
          name="comment"
          rows={3}
        />
      </label>

      <FormError error={state.error} />
      <button className="button" disabled={isPending} type="submit">
        Submit for review
      </button>
    </form>
  );
}
