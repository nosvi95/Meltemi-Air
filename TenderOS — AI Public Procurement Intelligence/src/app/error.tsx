"use client";

import { Button } from "@/components/ui/primitives";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-8 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-1 max-w-md text-sm text-muted">The error has been logged{error.digest ? ` (reference ${error.digest})` : ""}. Your data has not been changed by this error.</p>
      <Button onClick={reset} className="mt-5">Try again</Button>
    </div>
  );
}
