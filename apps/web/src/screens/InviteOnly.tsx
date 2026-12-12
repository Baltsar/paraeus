import type { ReactElement } from "react";
import { useCopy } from "../ui";

// Online without an invite only the made-up record is open. A page for one's own
// record says what opens it instead of showing a form that could not be used.
export function InviteOnly(): ReactElement {
  const { copy } = useCopy();
  return (
    <div className="wrap invite-only stack">
      <h1 className="invite-only-line">{copy.inviteOnly.line}</h1>
      <p>
        <a href="/">{copy.inviteOnly.back}</a>
      </p>
    </div>
  );
}
