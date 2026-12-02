import { useSignOut, type Me } from "@kynex/api-client-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Avatar, Ico, type IconName } from "./icons.tsx";

const ROLE_LABEL: Record<Me["role"], string> = { patient: "Patient", clinician: "Doctor", admin: "Admin" };

type NavItem = { href: string; label: string; icon: IconName };

/** The main sections for each role. Patients get V2 bottom tabs; the account page opens from the photo. */
const NAV: Record<Me["role"], NavItem[]> = {
  patient: [
    { href: "/", label: "Today", icon: "home" },
    { href: "/reports", label: "Progress", icon: "chart" },
    { href: "/visits", label: "Care", icon: "care" },
  ],
  clinician: [
    { href: "/", label: "Patients", icon: "users" },
    { href: "/clinic", label: "Attention", icon: "alert" },
    { href: "/calendar", label: "Schedule", icon: "cal" },
    { href: "/hours", label: "Hours & leave", icon: "clock" },
    { href: "/library", label: "Library", icon: "book" },
  ],
  admin: [
    { href: "/", label: "Overview", icon: "home" },
    { href: "/clinic", label: "Attention", icon: "alert" },
    { href: "/activity", label: "Activity", icon: "activity" },
    { href: "/calendar", label: "Schedule", icon: "cal" },
    { href: "/hours", label: "Hours & leave", icon: "clock" },
    { href: "/library", label: "Library", icon: "book" },
    { href: "/accounts", label: "Accounts", icon: "user" },
    { href: "/questions", label: "Questions", icon: "list" },
  ],
};

function isHere(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

/** Sign-out button; reloads from scratch so nothing about this person stays in the page's memory. */
export function SignOutButton({ className = "" }: { className?: string }) {
  const signOut = useSignOut({ mutation: { onSettled: () => window.location.assign("/") } });
  return (
    <button type="button" className={className} disabled={signOut.isPending} onClick={() => signOut.mutate()}>
      <Ico name="logout" size={18} /> Sign out
    </button>
  );
}

/** Frame shared by every signed-in page (Mobile Screens v2 top bar; bottom tabs for patients). */
export function Shell({
  me,
  title,
  subtitle,
  children,
  back,
  aside,
  wide = false,
}: {
  me: Me;
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: { href: string; label: string };
  aside?: ReactNode;
  /** Use the full width (dashboards on a laptop). */
  wide?: boolean;
}) {
  return me.role === "patient" ? (
    <PatientFrame me={me} title={title} subtitle={subtitle} back={back} aside={aside}>
      {children}
    </PatientFrame>
  ) : (
    <StaffFrame me={me} title={title} subtitle={subtitle} back={back} aside={aside} wide={wide}>
      {children}
    </StaffFrame>
  );
}

type FrameProps = { me: Me; title: string; subtitle?: string; children: ReactNode; back?: { href: string; label: string }; aside?: ReactNode };

function TopBar({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: { href: string; label: string }; right?: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center gap-3">
      {back && (
        <Link href={back.href} aria-label={back.label} className="-ml-1 grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white">
          <Ico name="back" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        {subtitle && <p className="truncate text-[13px] font-medium text-ink-soft">{subtitle}</p>}
        <h1 className={`truncate font-bold tracking-[-0.025em] ${back ? "text-lg" : "text-[23px]"}`}>{title}</h1>
      </div>
      {right}
    </div>
  );
}

function PatientFrame({ me, title, subtitle, children, back, aside }: FrameProps) {
  const [path] = useLocation();
  return (
    <div className="min-h-dvh pb-28">
      <div className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-4 md:max-w-2xl">
        <TopBar
          title={title}
          subtitle={subtitle}
          back={back}
          right={
            <div className="flex items-center gap-2.5">
              {aside}
              {!back && (
                <Link href="/settings" aria-label="Account" className="rounded-full">
                  <Avatar name={me.displayName} />
                </Link>
              )}
            </div>
          }
        />
        {children}
      </div>
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pb-[max(env(safe-area-inset-bottom),14px)] pt-2 backdrop-blur">
        <div className="mx-auto flex max-w-md justify-around">
          {NAV.patient.map((n) => {
            const here = isHere(path, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={here ? "page" : undefined}
                className={`flex w-20 flex-col items-center gap-1 text-[11.5px] font-semibold ${here ? "text-ink" : "text-ink-faint"}`}
              >
                <span className={`grid h-8 w-14 place-items-center rounded-2xl ${here ? "bg-accent-100 text-accent-600" : ""}`}>
                  <Ico name={n.icon} size={23} />
                </span>
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function StaffFrame({ me, title, subtitle, children, back, aside, wide }: FrameProps & { wide: boolean }) {
  const [path] = useLocation();
  const width = wide ? "max-w-6xl" : "max-w-3xl";
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-white/90 backdrop-blur">
        <div className={`mx-auto flex ${width} items-center gap-3 px-5 py-3`}>
          <Link href="/" aria-label="Home" className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#FFB15C] to-accent-500 text-lg font-extrabold text-ink">
            K
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold leading-tight tracking-tight">{me.displayName}</p>
            <p className="truncate text-xs text-ink-soft">
              {ROLE_LABEL[me.role]} · {me.clinic.name}
            </p>
          </div>
          <SignOutButton className="flex items-center gap-1.5 rounded-full border border-field px-3.5 py-2 text-sm font-semibold text-ink-soft hover:bg-canvas disabled:opacity-50" />
        </div>
        <nav aria-label="Sections" className={`mx-auto flex ${width} gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
          {NAV[me.role].map((n) => {
            const here = isHere(path, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={here ? "page" : undefined}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold ${here ? "bg-accent-100 text-accent-700" : "text-ink-soft hover:bg-canvas"}`}
              >
                <Ico name={n.icon} size={17} />
                {n.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className={`mx-auto flex ${width} flex-col gap-5 px-5 py-5`}>
        <TopBar title={title} subtitle={subtitle} back={back} right={aside} />
        {children}
      </main>
    </div>
  );
}

/** A white card with an optional heading. */
export function Card({ title, children, tone = "plain" }: { title?: string; children: ReactNode; tone?: "plain" | "brand" }) {
  return (
    <section className={tone === "brand" ? "card-navy p-5" : "card p-5"}>
      {title && <h2 className="mb-1 text-[16.5px] font-semibold tracking-tight">{title}</h2>}
      {children}
    </section>
  );
}

/** "Coming next" list so testers know what each empty page will hold. */
export function ComingNext({ items }: { items: { module: string; text: string }[] }) {
  return (
    <Card title="Coming next">
      <ul className="mt-2 space-y-2 text-sm text-ink-soft">
        {items.map((item) => (
          <li key={item.module} className="flex gap-3">
            <span className="shrink-0 rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-700">{item.module}</span>
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Big link to the exercise library, shown on clinician and admin home pages. */
export function LibraryLink() {
  return (
    <Link href="/library" className="card-navy flex items-center justify-between gap-4 p-5">
      <span>
        <span className="block text-[16.5px] font-semibold">Exercise library</span>
        <span className="block text-sm text-[#B7C8D6]">25 exercises: steps, precautions, what the camera checks, and try each one with the camera.</span>
      </span>
      <Ico name="chev" className="text-[#FFB15C]" />
    </Link>
  );
}
