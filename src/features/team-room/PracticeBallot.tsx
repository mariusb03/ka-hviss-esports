import { useState } from "react";
import type { TeamHistory } from "../../data/team-history";
import { Ballot } from "./Ballot";
import { readPracticeVotes, writePracticeVote } from "./room-storage";
export default function PracticeBallot({ history, me }: { history: TeamHistory; me: string }) {
  const [owner, choose] = useState(me);
  const [items, update] = useState(() => readPracticeVotes());
  const [error, warn] = useState(false);
  async function save(ref: string, body?: string) {
    try {
      update(writePracticeVote(owner, ref, body));
      warn(false);
    } catch {
      warn(true);
    }
  }
  return (
    <>
      <Ballot
        practice={choose}
        games={history.matches}
        me={owner}
        items={items}
        busy={false}
        submit={(_, body, ref) => save(ref, body)}
        remove={(ref) => save(ref)}
      />
      {error && <p role="alert">Could not save the practice vote on this device.</p>}
    </>
  );
}
