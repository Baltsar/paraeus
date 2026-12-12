import { useEffect, useRef, useState, type ReactElement } from "react";
import { providerModel } from "../ai/providerModel";
import { PROVIDERS, providerById, type Provider, type ProviderId } from "../ai/providers";
import { askOnArrival, cleanKey, keyForAnotherService } from "../ai/route";
import { go, noteReturn } from "../router";
import { chooseRoute, removeKey, setKey, useAiSettings } from "../state/aiSettings";
import { ArrowIcon, useCopy } from "../ui";
import { RouteDrawing } from "./RouteDrawing";
import { CheckIcon, SignalList } from "./signals";

type Check = "empty" | "checking" | "works" | "wrong" | "foreign" | "unreachable" | "not-saved";

// Waits for the person to stop typing before the key is tried.
const CHECK_DELAY_MS = 400;

const Dot = ({ region }: { region: Provider["region"] }): ReactElement | null =>
  region === "eu" ? <i className="dot-eu" aria-hidden="true" /> : region === "outside" ? <i className="dot-out" aria-hidden="true" /> : null;

/**
 * C2: the person's own key. It shows where the text would go, what Paraeus
 * guarantees (solid), what the service says of itself (grey, with its terms)
 * and any caveat in those terms, and checks the key with a request that carries
 * no note. A key
 * that plainly belongs to another service is never sent. "Klar" is pressed
 * only once the key works.
 */
export function KeyScreen({ noteId }: { noteId: string }): ReactElement {
  const { copy } = useCopy();
  const k = copy.key;
  const settings = useAiSettings();
  const first = PROVIDERS[0];
  const initial: ProviderId = settings.route?.kind === "own" ? settings.route.provider : (first?.id ?? "berget");
  const [chosen, setChosen] = useState<ProviderId>(initial);
  const provider = providerById(chosen) ?? first;
  const [draft, setDraft] = useState("");
  const [check, setCheck] = useState<Check>("empty");
  const field = useRef<HTMLInputElement>(null);
  // Removing the stored key takes its button out of the page for the key
  // field; the focus follows it there instead of falling to the page top.
  const removing = useRef(false);
  const stored = settings.keys[chosen];
  useEffect(() => {
    if (removing.current && stored === undefined) {
      removing.current = false;
      field.current?.focus();
    }
  }, [stored]);
  const key = cleanKey(draft);

  // Tries the key in the field. A new draft or provider cancels the last try.
  useEffect(() => {
    if (provider === undefined) return;
    if (draft.trim() === "") {
      setCheck("empty");
      return;
    }
    if (key === null) {
      setCheck("wrong");
      return;
    }
    if (keyForAnotherService(key, provider.id)) {
      setCheck("foreign");
      return;
    }
    const controller = new AbortController();
    setCheck("checking");
    const timer = window.setTimeout(() => {
      providerModel
        .checkKey(provider, key, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setCheck(result);
        })
        .catch(() => undefined);
    }, CHECK_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, key, provider]);

  if (provider === undefined) {
    return (
      <div className="wrap">
        <a href={noteReturn.href(noteId)}>{k.back}</a>
      </div>
    );
  }

  const paste = async (): Promise<void> => {
    try {
      setDraft(await navigator.clipboard.readText());
    } catch {
      // The browser said no to reading the clipboard: the field takes a paste instead.
      field.current?.focus();
    }
  };

  const ready = check === "works" || (draft.trim() === "" && stored !== undefined);

  const done = async (): Promise<void> => {
    if (key !== null && check === "works" && !(await setKey(provider.id, key))) {
      setCheck("not-saved");
      return;
    }
    if (!(await chooseRoute({ kind: "own", provider: provider.id }))) {
      setCheck("not-saved");
      return;
    }
    askOnArrival(noteId);
    go(noteReturn.href(noteId));
  };

  const status: Record<Exclude<Check, "empty" | "works">, string> = {
    checking: k.checking,
    wrong: k.wrong,
    foreign: k.foreign(provider.shortName),
    unreachable: k.unreachable(provider.shortName),
    "not-saved": k.notSaved,
  };

  return (
    <div className="wrap">
      <div className="key-page">
        <a href={noteReturn.href(noteId)} className="row" style={{ gap: 6, fontWeight: 600 }}>
          <ArrowIcon back /> {k.back}
        </a>
        <h1 style={{ fontSize: "var(--t-h2)" }}>{k.title}</h1>

        <div className="chips" role="group" aria-label={k.providers}>
          {PROVIDERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              aria-pressed={item.id === chosen}
              onClick={() => {
                removing.current = false;
                setChosen(item.id);
                setDraft("");
              }}
            >
              <Dot region={item.region} />
              {item.shortName}
              {/* The dot says EU or not by colour alone; the words say it too. */}
              {item.region !== "unchecked" && (item.region === "eu" ? (
                <span className="visually-hidden"> ({k.inEu})</span>
              ) : (
                <span className="visually-hidden"> ({k.outside})</span>
              ))}
            </button>
          ))}
        </div>
        <p className="key-legend">
          <span>
            <i className="dot-eu" aria-hidden="true" />
            {k.inEu}
          </span>
          {PROVIDERS.some((item) => item.region === "outside") && (
            <span>
              <i className="dot-out" aria-hidden="true" />
              {k.outside}
            </span>
          )}
        </p>

        <div className="panel">
          <RouteDrawing size="full" via={false} destination={provider.name} place={provider.region === "eu" ? copy.consent.inEu : ""} />
          <div className="signals-group">
            <span className="signals-head">{k.ours}</span>
            <SignalList items={k.oursItems.map((text) => ({ tone: "ours" as const, text }))} />
          </div>
          <div className="signals-group">
            <span className="signals-head">
              <span>{k.theirs(provider.shortName)}</span>
              <a href={provider.termsUrl} target="_blank" rel="noopener noreferrer">
                {k.terms}
              </a>
            </span>
            <SignalList
              items={[
                ...(provider.claims.length === 0
                  ? [{ tone: "info" as const, text: k.unchecked(provider.shortName) }]
                  : provider.claims.map((text) => ({ tone: "claim" as const, text }))),
                ...(provider.caveat === null ? [] : [{ tone: "info" as const, text: provider.caveat }]),
              ]}
            />
          </div>
        </div>

        {stored !== undefined && draft.trim() === "" ? (
          <div className="key-block">
            <div className="key-stored">
              <span>
                {k.stored} •••• {stored.slice(-4)}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-small"
                onClick={() => {
                  removing.current = true;
                  void removeKey(provider.id);
                }}
              >
                {k.remove}
              </button>
            </div>
            <p className="key-status muted">{k.shared}</p>
          </div>
        ) : (
          <div className="key-block">
            <label htmlFor="own-key">{k.label}</label>
            <div className="key-input" data-state={check}>
              <input
                id="own-key"
                ref={field}
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button type="button" className="btn btn-secondary" onClick={() => void paste()}>
                {k.paste}
              </button>
            </div>
            <div aria-live="polite">
              {check === "works" ? (
                <p className="okline">
                  <CheckIcon />
                  <span>{k.works}</span>
                </p>
              ) : check === "empty" ? null : (
                <p className="key-status">{status[check]}</p>
              )}
            </div>
            <p className="key-status muted">{k.shared}</p>
          </div>
        )}

        <p className="key-cost">
          {k.noKey}{" "}
          <a href={provider.keyUrl} target="_blank" rel="noopener noreferrer">
            {k.getKey(provider.shortName)}
          </a>{" "}
          {provider.cost}
        </p>

        <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => void done()}>
          {k.done}
        </button>
      </div>
    </div>
  );
}
