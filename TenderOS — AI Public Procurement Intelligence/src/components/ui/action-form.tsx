"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { VariantProps } from "class-variance-authority";
import type { ActionResult } from "@/lib/actions/result";
import { Button, buttonVariants } from "./primitives";
import { cn } from "@/lib/utils";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

const PendingContext = createContext(false);

/**
 * Form bound to a server action. Submits through a transition (instead of the
 * native form action) so that React does not reset user input when the server
 * returns a validation error. Shows pending state and inline feedback; resets
 * only on success when `resetOnSuccess` is set. Without JavaScript the native
 * `action` still works (progressive enhancement).
 */
export function ActionForm({ action, children, className, resetOnSuccess, showMessage = true, onSuccessRefresh = true }: {
  action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean; showMessage?: boolean; onSuccessRefresh?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: false });
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!state.ok) return;
    if (resetOnSuccess) ref.current?.reset();
    if (state.redirect) router.push(state.redirect);
    else if (onSuccessRefresh) router.refresh();
  }, [state, resetOnSuccess, router, onSuccessRefresh]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    startTransition(() => formAction(fd));
  }

  return (
    <PendingContext.Provider value={pending}>
      <form ref={ref} action={formAction} onSubmit={onSubmit} className={className} aria-busy={pending}>
        {children}
        {showMessage && !pending && state.error && <p role="alert" className="mt-2 rounded border border-bad-700/20 bg-bad-50 px-2.5 py-1.5 text-[13px] text-bad-700">{state.error}</p>}
        {showMessage && !pending && state.ok && state.message && <p role="status" className="mt-2 rounded border border-ok-700/20 bg-ok-50 px-2.5 py-1.5 text-[13px] text-ok-700">{state.message}</p>}
      </form>
    </PendingContext.Provider>
  );
}

export function SubmitButton({ children, pendingText, className, variant, size, name, value, confirm, disabled, title }: {
  children: ReactNode; pendingText?: string; className?: string; name?: string; value?: string; confirm?: string; disabled?: boolean; title?: string;
} & VariantProps<typeof buttonVariants>) {
  const ctxPending = useContext(PendingContext);
  const { pending: formPending } = useFormStatus();
  const pending = ctxPending || formPending;
  return (
    <Button
      type="submit" disabled={pending || disabled} title={title} variant={variant} size={size} name={name} value={value}
      className={cn(className)}
      onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}
    >
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
