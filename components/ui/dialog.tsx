"use client";
import { useEffect, useRef, type ReactNode } from "react";
/** Native dialog: focus trap, Escape and inert background come from the platform. */
export function Dialog({ open, onClose, children, label, variant = "sheet" }: { open: boolean; onClose: () => void; children: ReactNode; label: string; variant?: "sheet" | "full" | "menu" }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (open && !d.open) { d.showModal(); document.documentElement.style.overflow = "hidden"; } if (!open && d.open) d.close(); return () => { document.documentElement.style.overflow = ""; }; }, [open]);
  return (
    <dialog ref={ref} aria-label={label} className={`dlg dlg-${variant}`} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && <div className="dlg-in">{variant !== "menu" && <button type="button" className="dlg-x" onClick={onClose} aria-label="Close"><Icon name="close" /></button>}{children}</div>}
    </dialog>
  );
}
const paths = {
  close: "M5 5l14 14M19 5L5 19", sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11", mute: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM16 9.5l5 5M21 9.5l-5 5", menu: "M4 8.5h16M4 15.5h16",
  share: "M12 15V4M8 7.5L12 3.5l4 4M5 12.5V20h14v-7.5", replay: "M4.5 12a7.5 7.5 0 107.5-7.5H6M9 1.5l-3 3 3 3", flag: "M6 21V4h11l-2 4 2 4H6", prev: "M14.5 5l-7 7 7 7", next: "M9.5 5l7 7-7 7", pause: "M9 5v14M15 5v14", play: "M8 5l11 7-11 7V5z", check: "M5 12.5l4.5 4.5L19 7.5", copy: "M9 9h10v11H9zM15 9V4H5v11h4", up: "M6 14.5l6-6 6 6", down: "M6 9.5l6 6 6-6", bell: "M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15l1.5-2zM10 21h4", download: "M12 4v11M8 11.5l4 4 4-4M5 20h14",
} as const;
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>; }
