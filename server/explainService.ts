import {
  fallbackExplanation,
  parseExplainRequest,
  validateExplanation,
  type ExplainRequest,
} from "../src/lib/explain/contract";
import { buildPrompt } from "../src/lib/explain/prompt";
import { callMockModel, MOCK_BEHAVIOURS, type MockBehaviour } from "../src/lib/explain/mockModel";

/**
 * Server-side LLM adapter. Secrets are read here from the server
 * environment and never reach the browser bundle.
 */
export interface ExplainSettings {
  adapter: "mock" | "remote";
  mockBehaviour: MockBehaviour;
  apiUrl?: string;
  apiKey?: string;
  timeoutMs: number;
}

export type ExplanationSource = "mock-model" | "remote-model" | "fallback";

export interface ExplainResult {
  status: number;
  body:
    | { explanation: string; source: ExplanationSource; notice?: string }
    | { error: string };
}

export function settingsFromEnv(env: Record<string, string | undefined>): ExplainSettings {
  const behaviour = env.EXPLAIN_MOCK_BEHAVIOUR as MockBehaviour | undefined;
  const timeout = Number(env.EXPLAIN_TIMEOUT_MS);
  return {
    adapter: env.EXPLAIN_ADAPTER === "remote" ? "remote" : "mock",
    mockBehaviour: behaviour && MOCK_BEHAVIOURS.includes(behaviour) ? behaviour : "normal",
    apiUrl: env.EXPLAIN_API_URL,
    apiKey: env.EXPLAIN_API_KEY,
    timeoutMs: Number.isInteger(timeout) && timeout > 0 && timeout <= 10_000 ? timeout : 2_000,
  };
}

async function callRemoteModel(request: ExplainRequest, settings: ExplainSettings, signal: AbortSignal) {
  if (!settings.apiKey) throw new Error("Model API key is not configured.");
  if (!settings.apiUrl) throw new Error("Model API URL is not configured.");
  const response = await fetch(settings.apiUrl, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify(buildPrompt(request)),
    signal,
  });
  if (!response.ok) throw new Error(`Model API returned HTTP ${response.status}.`);
  return response.json();
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Model did not answer within ${ms} ms.`));
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function explainAvailability(input: unknown, settings: ExplainSettings): Promise<ExplainResult> {
  const parsed = parseExplainRequest(input);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  const request = parsed.value;

  const fallback = (notice: string): ExplainResult => ({
    status: 200,
    body: { explanation: fallbackExplanation(request), source: "fallback", notice },
  });

  let output: unknown;
  try {
    output = await withTimeout(settings.timeoutMs, (signal) =>
      settings.adapter === "remote"
        ? callRemoteModel(request, settings, signal)
        : callMockModel(request, settings.mockBehaviour, signal),
    );
  } catch (error) {
    return fallback(error instanceof Error ? error.message : "Model call failed.");
  }

  const checked = validateExplanation(output, request);
  if (!checked.ok) return fallback(`Model output rejected: ${checked.error}`);
  return {
    status: 200,
    body: { explanation: checked.value, source: settings.adapter === "remote" ? "remote-model" : "mock-model" },
  };
}
