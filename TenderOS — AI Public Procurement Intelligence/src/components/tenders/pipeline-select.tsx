import { pipelineAction } from "@/app/actions/tenders";

const STAGES = [["none", "Not tracked"], ["watching", "Watching"], ["evaluating", "Evaluating"], ["preparing", "Preparing bid"], ["submitted", "Submitted"], ["dismissed", "Dismissed"]] as const;

export function PipelineSelect({ tenderId, value, disabled }: { tenderId: string; value?: string; disabled?: boolean }) {
  return (
    <form action={pipelineAction} className="flex items-center gap-1">
      <input type="hidden" name="tenderId" value={tenderId} />
      <select name="pipeline" defaultValue={value ?? "none"} disabled={disabled} aria-label="Pipeline stage"
        className="h-8 rounded-md border border-line-strong bg-white px-2 text-[13px]">
        {STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button disabled={disabled} className="h-8 rounded-md border border-line-strong bg-white px-2 text-[12px] font-medium hover:bg-paper disabled:opacity-50">Set</button>
    </form>
  );
}
