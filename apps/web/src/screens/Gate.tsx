import type { ReactElement } from "react";
import { Wordmark } from "../ui";

// What the online build shows while the invite is checked, and for the moment
// before a refused invite goes back to the door: the wordmark only, no navigation.
export function Gate(): ReactElement {
  return (
    <div className="shell">
      <header className="topbar">
        <div className="wrap">
          <Wordmark />
        </div>
      </header>
      <main id="main" />
    </div>
  );
}
