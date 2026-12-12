import { useEffect, type ReactElement } from "react";
import { goToTopInstead, hrefFor } from "../router";
import { useApp } from "../state/app";

// "#/demo" is the door's way into the made-up record. It opens on the left hip,
// where the door's story ends, and leaves no entry behind: Back from the body
// goes to the door, not to an address that would open the demo again.
export function DemoStart(): ReactElement | null {
  const { actions } = useApp();
  useEffect(() => {
    actions.startDemo();
    goToTopInstead(hrefFor.bodyAt("hip-left"));
  }, [actions]);
  return null;
}
