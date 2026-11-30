import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth/context";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/primitives";
import { demoLoginAction, loginAction } from "@/app/actions/auth";

export const metadata = { title: "Sign in" };

export default async function Login() {
  if (await getAuth()) redirect("/app");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm text-muted">Welcome back to your procurement workspace.</p>
      <ActionForm action={loginAction} className="mt-8 space-y-4" onSuccessRefresh={false}>
        <Field label="Work email"><Input name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password"><Input name="password" type="password" autoComplete="current-password" required /></Field>
        <SubmitButton className="w-full" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      <div className="my-6 flex items-center gap-3 text-xs text-muted"><div className="h-px flex-1 bg-line" />or<div className="h-px flex-1 bg-line" /></div>
      <form action={demoLoginAction}>
        <button className="h-9 w-full rounded-md border border-line-strong bg-white text-sm font-medium hover:bg-paper">Explore the sample workspace</button>
      </form>
      <p className="mt-2 text-center text-xs text-muted">Fictional company and tenders, clearly marked as sample data.</p>
      <p className="mt-8 text-center text-sm text-muted">New to TenderOS? <Link href="/signup" className="font-medium text-ink underline underline-offset-2">Create an account</Link></p>
    </>
  );
}
