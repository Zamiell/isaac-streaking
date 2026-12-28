import type { UnlinkedPlayer } from "@/lib/importedStreaks";

interface Props {
  readonly players: readonly UnlinkedPlayer[];
}

/** The options of a "select" element. */
export function PlayerOptions({ players }: Props) {
  return players.map(({ playerName, profileUrl }) => (
    <option key={profileUrl} value={profileUrl}>
      {playerName} ({profileUrl.replace(/^https:\/\/(?:w{3}\.)?/v, "")})
    </option>
  ));
}
