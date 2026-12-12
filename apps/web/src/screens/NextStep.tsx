import { useId, useState, type ReactElement } from "react";
import { cloudBuild } from "../build";
import { currentInvite, INVITE_PARAM } from "../online/invite";
import { hrefFor } from "../router";
import { ArrowIcon, useCopy } from "../ui";
import { NameStory } from "./ClosingSheet";

// The address to open on a computer. In the online build it carries the invite, so
// the computer opens without asking for it again; the address bar never shows it.
const linkForComputer = (): string => {
  const url = new URL("/", window.location.origin);
  const invite = cloudBuild ? currentInvite() : null;
  if (invite !== null) url.searchParams.set(INVITE_PARAM, invite);
  return url.toString();
};

type Copied = "not-yet" | "copied" | "failed";

// The next step: the whole record on the body. Getting it takes a computer with
// Chrome, so a phone offers the link instead. Both are in the page and the width
// decides which one shows. Then where the name comes from.
export function NextStep(): ReactElement {
  const s = useCopy().copy.nextStep;
  const title = useId();
  const [copied, setCopied] = useState<Copied>("not-yet");
  const copyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(linkForComputer());
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <section className="next-step" aria-labelledby={title}>
      <h2 id={title}>{s.title}</h2>
      <a className="next-desktop" href={hrefFor.import}>
        <span>{s.import}</span>
        <ArrowIcon />
      </a>
      <div className="next-phone">
        <button type="button" className="btn btn-secondary" onClick={() => void copyLink()}>
          {s.copyLink}
        </button>
        <p role="status">{copied === "copied" ? s.copied : copied === "failed" ? `${s.copyFailed} ${linkForComputer()}` : ""}</p>
      </div>
      <NameStory />
    </section>
  );
}
