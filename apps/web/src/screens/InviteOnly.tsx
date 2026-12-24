import type { ReactElement } from "react";
import { hrefFor } from "../router";
import { useApp } from "../state/app";
import { markDemo } from "../state/demoSession";
import { useCopy } from "../ui";

// Online without an invite only the made-up record is open. A page for one's own
// record says what opens it, and the way back to the made-up record stands first:
// the person came from there and has not asked to leave it.
export function InviteOnly(): ReactElement {
  const { copy } = useCopy();
  const { state } = useApp();
  const inDemo = state.mode === "demo";
  return (
    <div className="wrap invite-only stack">
      <h1 className="invite-only-line">{copy.inviteOnly.line}</h1>
      <p className="invite-only-text">{copy.inviteOnly.text}</p>
      <p className="row">
        <a className="btn btn-primary" href={inDemo ? hrefFor.overview : hrefFor.demo}>
          {copy.inviteOnly.demo}
        </a>
        <a className="btn btn-secondary" href="/" onClick={() => markDemo(false)}>
          {copy.inviteOnly.back}
        </a>
      </p>
    </div>
  );
}
