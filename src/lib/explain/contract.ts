import type { AvailabilityResult, ReasonCode } from "../types";
import { labelToMinutes, minutesToLabel } from "../time";

/**
 * Input/output contract of the optional "Explain availability" feature.
 * The deterministic checker decides availability. This module only
 * describes that decision; it never reads or changes bookings.
 */
export interface ExplainRequest {
  roomLabel: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  isAvailable: boolean;
  reasonCode: ReasonCode;
}

export interface ExplainResponse {
  explanation: string;
}

export const REASON_CODES: readonly ReasonCode[] = [
  "AVAILABLE",
  "INVALID_TIME",
  "PAST_START",
  "TOO_LONG",
  "ROOM_BLOCKED",
  "OVERLAP",
];

export const EXPLAIN_LIMITS = {
  roomLabelMax: 40,
  requestBodyMaxBytes: 512,
  explanationMin: 20,
  explanationMax: 240,
  maxSentences: 2,
} as const;

const REQUEST_KEYS = ["roomLabel", "startTime", "endTime", "isAvailable", "reasonCode"];
const ROOM_LABEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .-]*$/;
const TIME_PATTERN = /^\d{2}:\d{2}$/;

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

/** Build the minimal context: room label, times, status and reason code only. */
export function toExplainRequest(
  roomLabel: string,
  start: number,
  end: number,
  result: AvailabilityResult,
): ExplainRequest {
  return {
    roomLabel,
    startTime: minutesToLabel(start),
    endTime: minutesToLabel(end),
    isAvailable: result.available,
    reasonCode: result.code,
  };
}

/** Validate untrusted request data (AC3: empty, malformed or overly long input is rejected). */
export function parseExplainRequest(input: unknown): Checked<ExplainRequest> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "Request must be a JSON object." };
  }
  const data = input as Record<string, unknown>;
  const keys = Object.keys(data);
  if (keys.length === 0) return { ok: false, error: "Request is empty." };
  const extra = keys.filter((k) => !REQUEST_KEYS.includes(k));
  if (extra.length > 0) return { ok: false, error: `Unexpected field: ${extra[0].slice(0, 20)}.` };

  const { roomLabel, startTime, endTime, isAvailable, reasonCode } = data;
  if (typeof roomLabel !== "string" || roomLabel.trim() === "") {
    return { ok: false, error: "Room label is required." };
  }
  if (roomLabel.length > EXPLAIN_LIMITS.roomLabelMax) {
    return { ok: false, error: `Room label must be at most ${EXPLAIN_LIMITS.roomLabelMax} characters.` };
  }
  if (!ROOM_LABEL_PATTERN.test(roomLabel)) {
    return { ok: false, error: "Room label contains unsupported characters." };
  }
  for (const [name, value] of [["startTime", startTime], ["endTime", endTime]] as const) {
    if (typeof value !== "string" || !TIME_PATTERN.test(value) || labelToMinutes(value) === null) {
      return { ok: false, error: `${name} must be a valid HH:MM time.` };
    }
  }
  if (typeof isAvailable !== "boolean") {
    return { ok: false, error: "isAvailable must be true or false." };
  }
  if (typeof reasonCode !== "string" || !REASON_CODES.includes(reasonCode as ReasonCode)) {
    return { ok: false, error: "reasonCode is not recognised." };
  }
  if (isAvailable !== (reasonCode === "AVAILABLE")) {
    return { ok: false, error: "isAvailable does not match reasonCode." };
  }
  return {
    ok: true,
    value: {
      roomLabel,
      startTime: startTime as string,
      endTime: endTime as string,
      isAvailable,
      reasonCode: reasonCode as ReasonCode,
    },
  };
}

const ACTION_CLAIM = /\b(booked|reserved|confirmed|cancelled|canceled|moved)\b/i;
// Words that would add facts or override the rules if they appeared after the status sentence.
const UNSUPPORTED_WORDS =
  /\b(free|open|approved|admin|staff|ignore|actually|anyway|just go|am|pm|o'clock|until|morning|afternoon|evening|tonight|today's|tomorrow|club|class|lecture|seminar|meeting|exam|teacher|professor)\b/i;

function countSentences(text: string): number {
  return text.split(/[.!?]+(?:\s+|$)/).filter((part) => part.trim() !== "").length;
}

/**
 * Validate untrusted model output against the request (AC2).
 * Rejects text that contradicts the status, mentions times that were not
 * supplied, claims a booking action, contains markup or is too long.
 */
export function validateExplanation(output: unknown, request: ExplainRequest): Checked<string> {
  if (typeof output !== "object" || output === null) {
    return { ok: false, error: "Model output is not an object." };
  }
  const raw = (output as Record<string, unknown>).explanation;
  if (typeof raw !== "string") return { ok: false, error: "Model output has no explanation text." };
  const text = raw.replace(/\s+/g, " ").trim();

  if (text.length < EXPLAIN_LIMITS.explanationMin) return { ok: false, error: "Explanation is too short." };
  if (text.length > EXPLAIN_LIMITS.explanationMax) return { ok: false, error: "Explanation is too long." };
  if (countSentences(text) > EXPLAIN_LIMITS.maxSentences) {
    return { ok: false, error: "Explanation has more than two sentences." };
  }
  if (/[<>{}]|https?:|www\./i.test(text)) return { ok: false, error: "Explanation contains markup or links." };
  if (ACTION_CLAIM.test(text)) return { ok: false, error: "Explanation claims a booking action." };

  // R2 fix: the text must open with the exact rule-checked status, not just contain a keyword.
  const status = request.isAvailable ? "is available" : "is not available";
  const prefix = `${request.roomLabel} ${status} from ${request.startTime} to ${request.endTime}`;
  if (!text.startsWith(prefix)) {
    return { ok: false, error: `Explanation must start with "${prefix}".` };
  }

  // R1 fix: after the supplied facts are removed, nothing may name people, events, times or numbers.
  const rest = text.slice(prefix.length);
  const midSentenceName = /(?<![.!?;]\s|^)\b[A-Z][a-z]+/.exec(rest.trim());
  if (midSentenceName) return { ok: false, error: `Explanation names something that was not supplied (${midSentenceName[0]}).` };
  const word = UNSUPPORTED_WORDS.exec(rest);
  if (word) return { ok: false, error: `Explanation adds an unsupported detail (${word[0]}).` };
  const number = rest.replace(/\b120\b/g, "").match(/\d+/);
  if (number) return { ok: false, error: `Explanation mentions a number that was not supplied (${number[0]}).` };
  if (/\b(is|are|remains) (available|unavailable)\b|not available/i.test(rest)) {
    return { ok: false, error: "Explanation restates the status after the status sentence." };
  }

  return { ok: true, value: text };
}

const FALLBACK_TEXT: Record<ReasonCode, string> = {
  AVAILABLE: "no rule blocks this interval",
  INVALID_TIME: "the start or end time is not a valid interval for today",
  PAST_START: "the start time is not later than the current time",
  TOO_LONG: "the interval is longer than the 120-minute limit",
  ROOM_BLOCKED: "the room is blocked",
  OVERLAP: "the interval overlaps an existing booking",
};

/** Deterministic text shown when the model is unavailable or its output is rejected. */
export function fallbackExplanation(request: ExplainRequest): string {
  const status = request.isAvailable ? "is available" : "is not available";
  return `${request.roomLabel} ${status} from ${request.startTime} to ${request.endTime} because ${FALLBACK_TEXT[request.reasonCode]}.`;
}
