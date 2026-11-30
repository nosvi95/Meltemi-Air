import { ButtonLink } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-8 text-center">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted">404</div>
      <h1 className="mt-2 text-xl font-semibold">This page doesn’t exist or you don’t have access to it.</h1>
      <p className="mt-1 text-sm text-muted">Records belonging to other organisations are never shown.</p>
      <ButtonLink href="/app" className="mt-5">Back to dashboard</ButtonLink>
    </div>
  );
}
