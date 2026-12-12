import { createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { copies, type Copy, type Language } from "./copy";

type LanguageValue = { language: Language; copy: Copy; setLanguage: (language: Language) => void };

const LanguageContext = createContext<LanguageValue | null>(null);

const readLanguage = (): Language => {
  try {
    return localStorage.getItem("paraeus-lang") === "en" ? "en" : "sv";
  } catch {
    return "sv";
  }
};

export function LanguageProvider({ children }: { children: ReactNode }): ReactElement {
  const [language, setLanguageState] = useState<Language>(readLanguage);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const setLanguage = (next: Language): void => {
    setLanguageState(next);
    try {
      localStorage.setItem("paraeus-lang", next);
    } catch {
      // A remembered language is a convenience; the page works without it.
    }
  };
  return <LanguageContext.Provider value={{ language, copy: copies[language], setLanguage }}>{children}</LanguageContext.Provider>;
}

export function useCopy(): LanguageValue {
  const value = useContext(LanguageContext);
  if (value === null) throw new Error("useCopy must be used inside LanguageProvider.");
  return value;
}

/** The brand only ever appears as this wordmark, never inside running text. */
export function Wordmark(): ReactElement {
  return (
    <a className="wordmark" href="#/" aria-label="Paraeus">
      <img src="/brand/paraeus-mark.svg" alt="" width="22" height="28" />
      <span aria-hidden="true">
        Paraeus<sup>TM</sup>
      </span>
    </a>
  );
}

// One mark for "read this one carefully", the same everywhere: a circle half
// filled, for something not settled yet. Calm on purpose: it is not an alarm.
export function CarefulIcon({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5z" fill="currentColor" />
    </svg>
  );
}

// Something that should be here is not: a dashed ring, left empty.
export function GapIcon({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="1.4 2.4" />
    </svg>
  );
}

export function LockIcon({ size = 18 }: { size?: number }): ReactElement {
  return (
    <svg viewBox="0 0 18 18" width={size} height={size} aria-hidden="true">
      <rect x="3.5" y="8" width="11" height="8" rx="2" fill="currentColor" />
      <path d="M6 8V5.8a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function QuestionIcon({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.6-.8 1.2v.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="11.6" r=".9" fill="currentColor" />
    </svg>
  );
}

export function ArrowIcon({ size = 16, back = false }: { size?: number; back?: boolean }): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" style={back ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Region values that have no side light both sides; the words still say which. */
export function regionName(value: string, copy: Copy): string {
  return copy.regions[value] ?? value;
}
