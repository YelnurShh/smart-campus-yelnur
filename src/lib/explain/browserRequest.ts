import {
  fallbackExplanation,
  parseExplainRequest,
  validateExplanation,
  type ExplainRequest,
} from "./contract";

export type ExplanationOutcome =
  | { kind: "generated"; text: string; source: "mock-model" | "remote-model" }
  | { kind: "fallback"; text: string; notice: string }
  | { kind: "rejected"; error: string };

export const BROWSER_TIMEOUT_MS = 3_000;

/**
 * Browser side of the feature. It sends only the minimal request to the
 * server adapter, re-validates the reply and falls back to deterministic
 * text on any failure. It never receives or sends an API key.
 */
export async function requestExplanation(
  request: ExplainRequest,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number; endpoint?: string } = {},
): Promise<ExplanationOutcome> {
  const parsed = parseExplainRequest(request);
  if (!parsed.ok) return { kind: "rejected", error: parsed.error };

  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? BROWSER_TIMEOUT_MS);
  const fallback = (notice: string): ExplanationOutcome => ({
    kind: "fallback",
    text: fallbackExplanation(parsed.value),
    notice,
  });

  try {
    const response = await fetchImpl(options.endpoint ?? "/api/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(parsed.value),
      signal: controller.signal,
    });
    if (!response.ok) return fallback(`Explanation service returned HTTP ${response.status}.`);
    const data = (await response.json()) as Record<string, unknown>;
    const checked = validateExplanation(data, parsed.value);
    if (!checked.ok) return fallback(checked.error);
    if (data.source === "fallback") {
      return { kind: "fallback", text: checked.value, notice: String(data.notice ?? "Model unavailable.") };
    }
    const source = data.source === "remote-model" ? "remote-model" : "mock-model";
    return { kind: "generated", text: checked.value, source };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return fallback(aborted ? "Explanation request timed out." : "Explanation service could not be reached.");
  } finally {
    clearTimeout(timer);
  }
}
