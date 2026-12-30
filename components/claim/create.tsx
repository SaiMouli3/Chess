"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { setDraft, useDraft } from "@/lib/client/draft";
import { Dialog } from "@/components/ui/dialog";
import { formatSecond } from "@/lib/time";
import { Steps } from "./steps";
import { StoryForm, StoryPreview, useFocusError, validateStory } from "./story-form";
export function Create() {
  const d = useDraft(), router = useRouter(), [errors, setErrors] = useState<Record<string, string>>({}), [peek, setPeek] = useState(false), focus = useFocusError();
  useEffect(() => { if (d && d.second === null) router.replace("/claim"); }, [d, router]);
  if (!d || d.second === null) return <div className="page wrap"><Steps at={1} /><div className="skel h-14 w-2/3 max-w-md" /></div>;
  const submit = (e: React.FormEvent) => { e.preventDefault(); const x = validateStory(d); setErrors(x); if (Object.keys(x).length) return focus(x); router.push("/claim/preview"); };
  return (
    <div className="page wrap"><Steps at={1} /><div className="split"><form noValidate onSubmit={submit}>
      <h1 className="h1 mb-3">What should the world remember?</h1><p className="lead mb-9 num">For {formatSecond(d.second)} UTC, every day for a year.</p>
      <StoryForm value={d} errors={errors} onChange={(p) => { setDraft({ ...p, previewed: false }); const k = Object.keys(p)[0]; if (Object.keys(errors).length) setErrors((x) => { const n = { ...x }; for (const y of Object.keys(n)) if (y === k || y.startsWith(`${k}.`)) delete n[y]; return n; }); }}>
        <div className="flex flex-wrap gap-3 pt-2"><button className="btn btn-gold grow sm:grow-0">See your preview</button><button type="button" className="btn btn-line lg:hidden" onClick={() => setPeek(true)}>Quick look</button></div></StoryForm></form>
      <aside className="hidden lg:block h-full" aria-label="Live preview"><StoryPreview d={d} second={d.second} /></aside></div>
      <Dialog open={peek} onClose={() => setPeek(false)} label="Preview"><StoryPreview d={d} second={d.second} /></Dialog></div>
  );
}
