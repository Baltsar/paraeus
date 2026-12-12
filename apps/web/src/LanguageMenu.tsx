import { useEffect, useRef, useState, type ReactElement } from "react";
import type { Language } from "./copy";
import { LockIcon, useCopy } from "./ui";

// The languages Paraeus speaks, each in its own words.
const SPOKEN: readonly { code: Language; native: string }[] = [
  { code: "sv", native: "Svenska" },
  { code: "en", native: "English" },
];

type Upcoming = { code: string; native: string; dir: "ltr" | "rtl"; sv: string; en: string };

// The languages 1177 also speaks, shown so that it is plain they are coming. None
// of them can be chosen yet.
const UPCOMING: readonly Upcoming[] = [
  { code: "ar", native: "العربية", dir: "rtl", sv: "Arabiska", en: "Arabic" },
  { code: "so", native: "Soomaali", dir: "ltr", sv: "Somaliska", en: "Somali" },
  { code: "fa", native: "فارسی", dir: "rtl", sv: "Persiska", en: "Persian" },
  { code: "prs", native: "دری", dir: "rtl", sv: "Dari", en: "Dari" },
  { code: "ti", native: "ትግርኛ", dir: "ltr", sv: "Tigrinja", en: "Tigrinya" },
  { code: "uk", native: "Українська", dir: "ltr", sv: "Ukrainska", en: "Ukrainian" },
  { code: "pl", native: "Polski", dir: "ltr", sv: "Polska", en: "Polish" },
  { code: "fi", native: "Suomi", dir: "ltr", sv: "Finska", en: "Finnish" },
  { code: "bs", native: "Bosanski / Hrvatski / Srpski", dir: "ltr", sv: "Bosniska, kroatiska, serbiska", en: "Bosnian, Croatian, Serbian" },
  { code: "ku", native: "Kurdî", dir: "ltr", sv: "Kurdiska", en: "Kurdish" },
  { code: "tr", native: "Türkçe", dir: "ltr", sv: "Turkiska", en: "Turkish" },
  { code: "es", native: "Español", dir: "ltr", sv: "Spanska", en: "Spanish" },
];

/** The language switch in the top bar: one button that opens the list. */
export function LanguageMenu(): ReactElement {
  const { copy, language, setLanguage } = useCopy();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = SPOKEN.find((spoken) => spoken.code === language)?.native ?? language;

  // A press outside the list or Escape closes it; Escape gives the focus back.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      if (event.target instanceof Node && root.current?.contains(event.target) !== true) setOpen(false);
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const choose = (next: Language): void => {
    setLanguage(next);
    setOpen(false);
    button.current?.focus();
  };

  return (
    <span className="language" ref={root}>
      <button
        ref={button}
        type="button"
        className="language-button"
        aria-expanded={open}
        aria-controls="language-list"
        aria-label={`${copy.nav.language}: ${current}`}
        onClick={() => setOpen(!open)}
      >
        {language.toUpperCase()}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      <div className="language-list" id="language-list" hidden={!open}>
        {SPOKEN.map((spoken) => (
          <button key={spoken.code} type="button" lang={spoken.code} aria-pressed={language === spoken.code} onClick={() => choose(spoken.code)}>
            {spoken.native}
          </button>
        ))}
        <p className="label">{copy.nav.soon}</p>
        {/* Text, not buttons: a coming language does nothing when pressed, so it
            must not be a tab stop a keyboard or screen reader user lands on and
            cannot use. It is still read in order, under "Kommer snart". */}
        {UPCOMING.map((upcoming) => (
          <span key={upcoming.code} className="language-soon" aria-disabled="true">
            <LockIcon size={14} />
            <span lang={upcoming.code} dir={upcoming.dir}>
              {upcoming.native}
            </span>
            <span className="language-name">{upcoming[language]}</span>
          </span>
        ))}
      </div>
    </span>
  );
}
