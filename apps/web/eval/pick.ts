import { maskForCopy, type AiTerm, type SourceDocument } from "@paraeus/core";
import { createLocalModel, type LocalModel } from "../src/ai/localModel";
import { tooLongForCloud } from "../src/ai/offer";
import { createProviderModel } from "../src/ai/providerModel";
import { PROVIDERS } from "../src/ai/providers";

// The model on the reviewer's own computer, as the local build runs it.
export const LOCAL_MODEL_URL = "http://127.0.0.1:8099";

// A busy provider is asked again after these pauses, so one 429 does not end a
// run of several hours. Still busy after the last, the run stops.
const BUSY_WAITS_MS: readonly number[] = [10_000, 30_000, 90_000];

export type PickedModel = {
  name: string;
  model: LocalModel;
  // What is sent for a document: what the app itself would send, or null when
  // the app would not offer it (a note too long for AI).
  input(document: SourceDocument): string | null;
};

type Env = Readonly<Record<string, string | undefined>>;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The model the MVP eval measures. MVP_PROVIDER names a provider in the table
 * and MVP_KEY is the founder's own key for it, read from the environment only
 * and never written anywhere. Without MVP_PROVIDER the local model is measured.
 */
export const pickModel = (
  env: Env,
  fetch: typeof globalThis.fetch,
  wait: (ms: number) => Promise<void> = pause,
): PickedModel => {
  const id = env.MVP_PROVIDER;
  if (id === undefined || id === "") {
    return {
      name: "the local model",
      model: createLocalModel({ url: LOCAL_MODEL_URL, enabled: true, fetch }),
      input: (document) => document.text,
    };
  }
  const provider = PROVIDERS.find((candidate) => candidate.id === id);
  if (provider === undefined) {
    throw new Error(`MVP_PROVIDER must be one of: ${PROVIDERS.map((candidate) => candidate.id).join(", ")}`);
  }
  const key = env.MVP_KEY;
  if (key === undefined || key === "") throw new Error(`MVP_KEY is needed for ${provider.id}`);
  const client = createProviderModel({ fetch });
  return {
    name: provider.name,
    // The app sends the masked note, with its header, and never one that is too long.
    input: (document) => {
      const text = maskForCopy(document).text;
      return tooLongForCloud(text) ? null : text;
    },
    model: {
      isUp: async (signal?: AbortSignal): Promise<boolean> =>
        (await client.checkKey(provider, key, signal ?? new AbortController().signal)) === "works",
      // A refused or broken reading stops the run: counted as no words, it would
      // lower the gate number for a reason that is not the explanations.
      explain: async (text: string, signal?: AbortSignal): Promise<AiTerm[]> => {
        for (let attempt = 0; ; attempt += 1) {
          const result = await client.explain(provider, key, text, signal ?? new AbortController().signal, () => undefined);
          if (result.ok) return result.terms;
          const pauseMs = BUSY_WAITS_MS[attempt];
          if (result.failure !== "busy" || pauseMs === undefined) throw new Error(`${provider.name}: ${result.failure}`);
          await wait(pauseMs);
        }
      },
    },
  };
};
