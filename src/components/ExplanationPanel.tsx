import { Info, Sparkles } from "lucide-react";
import type { ExplanationOutcome } from "@/lib/explain/browserRequest";

/**
 * Shows the explanation apart from the rule-checked status (AC5).
 * The text is rendered as plain React text, never as HTML.
 */
export function ExplanationPanel({ outcome }: { outcome: ExplanationOutcome }) {
  if (outcome.kind === "rejected") {
    return (
      <section role="status" className="rounded-2xl border border-slate-300 bg-white p-5 text-sm text-slate-700">
        Explanation request rejected: {outcome.error}
      </section>
    );
  }

  const generated = outcome.kind === "generated";
  return (
    <section
      role="status"
      aria-label="Availability explanation"
      className="rounded-2xl border border-dashed border-slate-300 bg-white p-5"
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {generated ? <Sparkles className="h-3.5 w-3.5" /> : <Info className="h-3.5 w-3.5" />}
        {generated
          ? `AI-generated explanation (${outcome.source === "mock-model" ? "mock model" : "model"})`
          : "Standard explanation (model unavailable)"}
      </p>
      <p className="mt-2 text-sm text-slate-800">{outcome.text}</p>
      <p className="mt-2 text-xs text-slate-500">
        {generated
          ? "This text only describes the result above. It does not decide availability or change bookings."
          : `${outcome.notice} This text comes directly from the booking rules.`}
      </p>
    </section>
  );
}
