import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db/store";
import { can, PERMISSIONS, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/auth/permissions";
import { ROLES } from "@/lib/types";
import { plan } from "@/lib/billing/plans";
import { subscriptionFor } from "@/lib/billing/usage";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge, Card, CardHeader, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui/primitives";
import { changeRoleAction, inviteAction, removeMemberAction } from "@/app/actions/company";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Team" };

export default async function Team() {
  const ctx = await requireOrg();
  const d = db();
  const members = d.members.filter((m) => m.orgId === ctx.orgId).map((m) => ({ ...m, user: d.users.find((u) => u.id === m.userId)! }));
  const manage = can(ctx.role, "members.manage");
  const limit = plan(subscriptionFor(ctx.orgId)?.plan ?? "starter").limits.members;

  return (
    <>
      <PageHeader title="Team" description={`${members.length} of ${limit >= 1000 ? "unlimited" : limit} seats used on your plan.`} />
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <Table>
            <thead><tr><Th>Member</Th><Th>Role</Th><Th>Joined</Th><Th></Th></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <Td><div className="font-medium">{m.user.name}{m.userId === ctx.user.id && <span className="ml-1 text-xs text-muted">(you)</span>}</div><div className="text-xs text-muted">{m.user.email}</div></Td>
                  <Td>
                    {manage && m.role !== "owner" && m.userId !== ctx.user.id ? (
                      <form action={changeRoleAction} className="flex gap-1">
                        <input type="hidden" name="memberId" value={m.id} />
                        <select name="role" defaultValue={m.role} className="h-8 rounded-md border border-line-strong bg-white px-2 text-[13px]">
                          {ROLES.filter((r) => r !== "owner" || ctx.role === "owner").map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}{r === "owner" ? " (transfer)" : ""}</option>)}
                        </select>
                        <button className="h-8 rounded-md border border-line-strong px-2 text-xs hover:bg-paper">Update</button>
                      </form>
                    ) : <Badge tone={m.role === "owner" ? "navy" : "neutral"}>{ROLE_LABELS[m.role]}</Badge>}
                  </Td>
                  <Td className="tabular text-muted">{fmtDate(m.createdAt)}</Td>
                  <Td>{manage && m.role !== "owner" && m.userId !== ctx.user.id && <form action={removeMemberAction}><input type="hidden" name="memberId" value={m.id} /><button className="text-xs text-bad-700 hover:underline">Remove</button></form>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        {manage && (
          <Card className="h-fit">
            <CardHeader title="Add a team member" description="Creates an account with a one-time temporary password if the person is new to TenderOS." />
            <ActionForm action={inviteAction} resetOnSuccess className="grid gap-3 px-5 py-4">
              <Field label="Email"><Input name="email" type="email" required /></Field>
              <Field label="Name"><Input name="name" /></Field>
              <Field label="Role"><Select name="role" defaultValue="bid_specialist">{ROLES.filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</Select></Field>
              <SubmitButton>Add member</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
      <Card className="mt-6">
        <CardHeader title="Roles and permissions" description="Enforced on the server for every action." />
        <Table>
          <thead><tr><Th>Permission</Th>{ROLES.map((r) => <Th key={r} className="text-center">{ROLE_LABELS[r]}</Th>)}</tr></thead>
          <tbody>
            {Object.entries(PERMISSIONS).map(([p, roles]) => (
              <tr key={p}><Td className="font-mono text-xs">{p}</Td>{ROLES.map((r) => <Td key={r} className="text-center">{(roles as readonly string[]).includes(r) ? "✓" : <span className="text-line-strong">—</span>}</Td>)}</tr>
            ))}
          </tbody>
        </Table>
        <div className="grid gap-2 border-t border-line px-5 py-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
          {ROLES.map((r) => <div key={r}><b>{ROLE_LABELS[r]}</b> — <span className="text-muted">{ROLE_DESCRIPTIONS[r]}</span></div>)}
        </div>
      </Card>
    </>
  );
}
