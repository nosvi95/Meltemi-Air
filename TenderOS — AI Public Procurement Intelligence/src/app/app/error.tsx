"use client";

import { Button, Card } from "@/components/ui/primitives";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <h1 className="text-lg font-semibold">This view couldn’t be loaded</h1>
      <p className="mt-1 text-sm text-muted">{error.message && error.message.length < 200 ? error.message : "An unexpected error occurred."}{error.digest ? ` (ref ${error.digest})` : ""}</p>
      <Button onClick={reset} className="mt-5">Try again</Button>
    </Card>
  );
}
