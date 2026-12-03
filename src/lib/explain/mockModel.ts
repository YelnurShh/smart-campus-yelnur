import type { ExplainRequest, ExplainResponse } from "./contract";
import type { ReasonCode } from "../types";

/**
 * MOCK LLM. No network call and no API key. It builds a reply from the
 * structured request so the contract can be demonstrated in class.
 * The behaviours other than "normal" exist only to test failure handling.
 */
export type MockBehaviour = "normal" | "slow" | "error" | "contradict" | "invent";

export const MOCK_BEHAVIOURS: readonly MockBehaviour[] = ["normal", "slow", "error", "contradict", "invent"];

const WHY: Record<ReasonCode, string> = {
  AVAILABLE: "Nothing in the booking rules blocks this time",
  INVALID_TIME: "The end must come after the start and both must fall within today",
  PAST_START: "Bookings have to start after the current time",
  TOO_LONG: "One booking can last at most 120 minutes",
  ROOM_BLOCKED: "The room is blocked, so no interval can be used right now",
  OVERLAP: "Your interval overlaps an existing booking; back-to-back times are allowed",
};

export function mockReply(request: ExplainRequest): ExplainResponse {
  const status = request.isAvailable ? "is available" : "is not available";
  return {
    explanation: `${request.roomLabel} ${status} from ${request.startTime} to ${request.endTime}. ${WHY[request.reasonCode]}.`,
  };
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    });
  });

export async function callMockModel(
  request: ExplainRequest,
  behaviour: MockBehaviour = "normal",
  signal?: AbortSignal,
): Promise<unknown> {
  await sleep(behaviour === "slow" ? 10_000 : 150, signal);
  switch (behaviour) {
    case "error":
      throw new Error("Simulated model API failure (HTTP 503).");
    case "contradict":
      return { explanation: `${request.roomLabel} is available, you can use it.` };
    case "invent":
      return {
        explanation: `${request.roomLabel} is not available because Physics Club holds it from 13:00 to 14:00.`,
      };
    default:
      return mockReply(request);
  }
}
