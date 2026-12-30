import Link from "next/link";
const steps = [["/claim", "Second"], ["/claim/create", "Story"], ["/claim/preview", "Preview"], ["/claim/checkout", "Reserve"]] as const;
export function Steps({ at }: { at: 0 | 1 | 2 | 3 }) { return <ol className="steps" aria-label="Progress">{steps.map(([h, l], i) => <li key={h} aria-current={i === at ? "step" : undefined} data-done={i < at || undefined}>{i < at ? <Link href={h}>{l}</Link> : l}</li>)}</ol>; }
