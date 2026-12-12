/**
 * The AI services a person can use with their own key. The online build's CSP
 * allows exactly these origins, and the key screen draws its chips from here.
 * Every claim is the service's own, with the date it was read; the release
 * check in vite.config.ts refuses an online build while one is unmeasured.
 */

export type ProviderId = "berget" | "mistral" | "openai" | "anthropic";

export type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

export type Provider = {
  id: ProviderId;
  name: string;
  // For the AI label: "AI · Berget · kan vara fel".
  shortName: string;
  origin: string;
  chatPath: string;
  model: string;
  // How a request is shaped: "chat" is OpenAI's chat completions, which Berget
  // and Mistral speak too; "messages" is Anthropic's.
  api: "chat" | "messages";
  // Fields the service needs beside the model, the messages and stream: the
  // token limit under the name it reads and, for a model that reasons before it
  // answers, how hard it thinks. A reasoning model counts its thinking in the
  // limit and takes no temperature.
  settings: { readonly [key: string]: Json };
  // Where the key is checked. Null: an empty request to chatPath. A path: a GET
  // there, for a service that answers a wrong key on chatPath without the CORS
  // headers a browser needs to read the answer.
  checkPath: string | null;
  region: "eu" | "outside" | "unchecked";
  claims: readonly string[];
  // An honest caveat from the service's own terms, shown under its claims.
  caveat: string | null;
  checked: string | null;
  termsUrl: string;
  keyUrl: string;
  cost: string;
  // Wrong or misleading according to both blind judges, per 100 explanations,
  // on set B. Null until the quality gate has run for this provider.
  measured: { wrongPer100: number; date: string } | null;
  // True only for the model behind the earlier test, where one to two in ten
  // explanations were wrong. The notice gives no other service that number.
  testedEarlier: boolean;
};

// A ceiling, not a cost: a service charges for the tokens it writes. It leaves
// room for the thinking a reasoning model does before the answer.
const REASONING_LIMIT = 16000;

export const PROVIDERS: readonly Provider[] = [
  {
    id: "berget",
    name: "Berget AI",
    shortName: "Berget",
    origin: "https://api.berget.ai",
    chatPath: "/v1/chat/completions",
    model: "google/gemma-4-31B-it",
    api: "chat",
    // The same settings as the model on the reviewer's own computer and the test path.
    settings: { temperature: 0, max_tokens: 2500 },
    checkPath: null,
    region: "eu",
    claims: ["Kör inom EU", "Sparar inte texten"],
    caveat: null,
    checked: "2026-12-06",
    termsUrl: "https://berget.ai/en/dpa",
    // Berget's own docs send people here to make a key (read 2026-12-07).
    keyUrl: "https://console.berget.ai/api-keys",
    cost: "5 euro gratis, sedan från 25 euro i månaden till Berget.",
    measured: null,
    testedEarlier: true,
  },
  {
    id: "mistral",
    name: "Mistral AI",
    shortName: "Mistral",
    // The EU address runs in the EU or EFTA; the global one makes no promise
    // about where it runs (docs.mistral.ai, regional inference, read 2026-12-11).
    origin: "https://api.eu.mistral.ai",
    chatPath: "/v1/chat/completions",
    // Large 4 always reasons; low is its least (read 2026-12-11).
    model: "mistral-large-4-0",
    api: "chat",
    settings: { reasoning_effort: "low", max_tokens: REASONING_LIMIT },
    checkPath: null,
    region: "eu",
    claims: ["Kör inom EU eller EFTA", "Sparar texten i 30 dagar"],
    caveat: "Mistral kan träna sin AI på texten tills du stänger av det under Privacy i admin.mistral.ai.",
    checked: "2026-12-11",
    // The privacy policy (effective 2026-09-03, read 2026-12-11): API input and
    // output kept 30 rolling days for abuse monitoring; training subject to opt-out.
    termsUrl: "https://legal.mistral.ai/terms/privacy-policy",
    keyUrl: "https://console.mistral.ai/api-keys",
    cost: "Du betalar Mistral för det du använder.",
    measured: null,
    testedEarlier: false,
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    origin: "https://api.openai.com",
    chatPath: "/v1/chat/completions",
    model: "gpt-6.2-sol",
    api: "chat",
    settings: { reasoning_effort: "low", max_completion_tokens: REASONING_LIMIT },
    checkPath: "/v1/models",
    region: "outside",
    // developers.openai.com, "Your data", read 2026-12-11.
    claims: ["Tränar inte på texten", "Sparar texten i upp till 30 dagar"],
    caveat: null,
    checked: "2026-12-11",
    termsUrl: "https://developers.openai.com/api/docs/guides/your-data",
    keyUrl: "https://platform.openai.com/api-keys",
    cost: "Du betalar OpenAI för det du använder. Ett ChatGPT-abonnemang räcker inte.",
    measured: null,
    testedEarlier: false,
  },
  {
    id: "anthropic",
    name: "Claude",
    shortName: "Claude",
    origin: "https://api.anthropic.com",
    chatPath: "/v1/messages",
    model: "claude-opus-5-5",
    api: "messages",
    settings: { max_tokens: REASONING_LIMIT, output_config: { effort: "low" } },
    checkPath: null,
    region: "outside",
    // privacy.claude.com, the articles on training and on how long an
    // organization's data is kept, read 2026-12-11.
    claims: ["Tränar inte på texten", "Raderar texten inom 30 dagar"],
    caveat: null,
    checked: "2026-12-11",
    termsUrl: "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data",
    keyUrl: "https://platform.claude.com/settings/keys",
    cost: "Du betalar Anthropic för det du använder. Ett Claude-abonnemang räcker inte.",
    measured: null,
    testedEarlier: false,
  },
];

export const providerById = (id: ProviderId): Provider | undefined => PROVIDERS.find((provider) => provider.id === id);

export const providerOrigins = (): string[] => PROVIDERS.map((provider) => provider.origin);

export const unmeasured = (providers: readonly Provider[] = PROVIDERS): ProviderId[] =>
  providers.filter((provider) => provider.measured === null).map((provider) => provider.id);
