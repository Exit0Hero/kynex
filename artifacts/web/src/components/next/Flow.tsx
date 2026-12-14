import type { ReactNode } from "react";
import { NIco } from "./NIco.tsx";

/** A full-height screen of a step-by-step flow (sign-up), narrow and centred on a computer. */
export function Flow({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh">
      <div className="nx-page mx-auto flex min-h-dvh max-w-[560px] flex-col px-4 py-5 lg:py-[30px]">{children}</div>
    </main>
  );
}

/** The bottom of a flow screen. `clear` keeps the button clear of the Kynex AI button on a phone. */
export function FlowFoot({ children, clear = false }: { children: ReactNode; clear?: boolean }) {
  return <div className={`mt-auto flex w-full flex-col pt-[18px] lg:max-w-[420px] lg:self-center lg:pr-0 ${clear ? "pr-[76px]" : ""}`}>{children}</div>;
}

export function RoundBack({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="nx-rb nx-g">
      <NIco name="back" />
    </button>
  );
}
