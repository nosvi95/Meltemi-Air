"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, HelpCircle, Loader2, Quote } from "lucide-react";
import type { QaAnswer } from "@/lib/types";
import { Badge, Button, Input } from "@/components/ui/primitives";

type State = { answer?: QaAnswer; error?: string; question?: string };

function Ask() {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending}>{pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Ask</Button>;
}

export function TenderQA({ tenderId, action, suggestions }: { tenderId: string; action: (s: State, fd: FormData) => Promise<State>; suggestions: string[] }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <div>
      <form action={formAction} className="flex gap-2">
        <input type="hidden" name="tenderId" value={tenderId} />
        <Input name="question" required minLength={3} maxLength={500} placeholder="e.g. Τι εγγυητική επιστολή απαιτείται; / What turnover is required?" defaultValue={state.question} />
        <Ask />
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <form key={s} action={formAction}><input type="hidden" name="tenderId" value={tenderId} /><input type="hidden" name="question" value={s} />
            <button className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted hover:border-line-strong hover:text-ink">{s}</button>
          </form>
        ))}
      </div>
      {state.error && <p className="mt-3 rounded border border-bad-700/20 bg-bad-50 px-3 py-2 text-[13px] text-bad-700">{state.error}</p>}
      {state.answer && (
        <div className="mt-4 rounded-md border border-line">
          <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
            {state.answer.verified ? <CheckCircle2 className="h-4 w-4 text-ok-700" /> : <HelpCircle className="h-4 w-4 text-warn-700" />}
            <span className="text-[13px] font-semibold">{state.answer.verified ? "Grounded in the documents" : "Could not be verified"}</span>
            <Badge tone="neutral" className="ml-auto">{state.answer.engine === "llm" ? "AI answer" : "Extractive search"}</Badge>
          </div>
          <p className="px-3.5 py-3 text-sm leading-relaxed whitespace-pre-line">{state.answer.answer}</p>
          {state.answer.citations.length > 0 && (
            <div className="space-y-2 border-t border-line bg-paper/60 px-3.5 py-3">
              {state.answer.citations.map((c, i) => (
                <div key={i} className="flex gap-2 text-[12.5px]">
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                  <span>“{c.excerpt}” <span className="break-words text-muted">— {c.filename}, p.{c.page}</span></span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
