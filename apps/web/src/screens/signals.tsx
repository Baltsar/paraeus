import type { ReactElement, ReactNode } from "react";

/**
 * The safety signals, without a padlock or a shield. A solid verdigris check is
 * what Paraeus itself guarantees in code. A grey check is a service's own claim,
 * shown beside a link to its terms. The info mark is an honest caveat.
 */
export type SignalTone = "ours" | "claim" | "info";

// Both glyphs start 1.9 units into their 16-unit box, so a list pulled left by
// 1.9 x 18/16 px puts every visible glyph on the text edge (see app.css).
const CHECK = <path d="M3 8.5 6.5 12 13 4.5" />;
const INFO = (
  <>
    <circle cx="8" cy="8" r="5.3" />
    <path d="M8 7.6V10.6M8 5.4V5.5" />
  </>
);

const Icon = ({ children, large = false }: { children: ReactNode; large?: boolean }): ReactElement => (
  <svg className={large ? "ico ico-lg" : "ico"} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

export const CheckIcon = (): ReactElement => <Icon>{CHECK}</Icon>;

export function SignalList({ items }: { items: { tone: SignalTone; text: ReactNode }[] }): ReactElement {
  return (
    <ul className="signals">
      {items.map((item, index) => (
        <li key={index} data-tone={item.tone}>
          <Icon>{item.tone === "info" ? INFO : CHECK}</Icon>
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

// The hand is the 24-unit Lucide pointer (ISC) drawn at 0.8, with a check of
// its own at the top right where it meets no finger.
const Hand = (): ReactElement => (
  <svg className="ico ico-lg ico-hand" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <g transform="translate(0 4) scale(0.8)">
      <path d="M10 9.5V4a2 2 0 0 0-4 0v10" />
      <path d="M14 10V9a2 2 0 0 0-4 0v1" />
      <path d="M18 11v-1a2 2 0 0 0-4 0v1" />
      <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </g>
    <path d="M15.5 5.2 18 7.7 22.5 3.2" />
  </svg>
);

const Eye = (): ReactElement => (
  <Icon large>
    <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
  </Icon>
);

const Page = (): ReactElement => (
  <Icon large>
    <path d="M4 1.5h5.5L12 4v10.5H4Z" />
    <path d="M6 7.5h4M6 10h4" />
  </Icon>
);

/** The three promises that hold for every way: only with a yes, all shown, one note at a time. */
export function PromiseBand({ labels }: { labels: readonly [string, string, string] }): ReactElement {
  const icons = [<Hand key="hand" />, <Eye key="eye" />, <Page key="page" />];
  return (
    <ul className="promises">
      {labels.map((label, index) => (
        <li key={label}>
          {icons[index]}
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

/** A device outline for "Sparas bara här": the record lives on this device. */
export const DeviceIcon = (): ReactElement => (
  <Icon>
    <rect x="4.5" y="1.5" width="7" height="13" rx="1.6" />
    <path d="M7 12.2h2" />
  </Icon>
);
