import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth/context";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/primitives";
import { signupAction } from "@/app/actions/auth";

export const metadata = { title: "Create account" };

export default async function Signup() {
  if (await getAuth()) redirect("/app");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted">14-day Professional trial. No card required.</p>
      <ActionForm action={signupAction} className="mt-8 space-y-4" onSuccessRefresh={false}>
        <Field label="Full name"><Input name="name" autoComplete="name" required /></Field>
        <Field label="Work email"><Input name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" hint="At least 10 characters."><Input name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
        <label className="flex items-start gap-2 text-[13px] text-muted">
          <input type="checkbox" name="consent" className="mt-0.5" required />
          <span>I agree to the <Link href="/legal/terms" className="underline">terms</Link> and have read the <Link href="/legal/privacy" className="underline">privacy notice</Link>.</span>
        </label>
        <SubmitButton className="w-full" pendingText="Creating account…">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-8 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-medium text-ink underline underline-offset-2">Sign in</Link></p>
    </>
  );
}
