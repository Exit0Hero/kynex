import { useSignOut, type Me } from "@kynex/api-client-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Avatar, Ico, type IconName } from "./icons.tsx";
import { useLang } from "../lib/lang.ts";
import { KynexAI, type KynexPrompt } from "./next/KynexAI.tsx";
import { NIco, type NIcoName } from "./next/NIco.tsx";
import { Bell } from "./notify/Bell.tsx";
import { useNotifySettings } from "../lib/notify.ts";
import { turnOffPush } from "../lib/push.ts";

const ROLE_LABEL: Record<Me["role"], string> = { patient: "Patient", clinician: "Doctor", admin: "Admin", family: "Family" };

type NavItem = { href: string; label: string; icon: IconName };

/**
 * The main sections for each role (Mobile Screens v2 and PC/Tablet Screens).
 * Phone: patients get bottom tabs, staff get a pill row. PC: side menu. Tablet: icon rail.
 */
const NAV: Record<Me["role"], NavItem[]> = {
  // Patients use the next look's own frame (PatientFrame below); this list is not drawn for them.
  patient: [],
  // Family members have their own pages (pages/family/FamilyHome.tsx) and never use this frame.
  family: [],
  clinician: [
    { href: "/clinic", label: "Attention", icon: "alert" },
    { href: "/", label: "Patients", icon: "users" },
    { href: "/chats", label: "Chats", icon: "chat" },
    { href: "/calendar", label: "Schedule", icon: "cal" },
    { href: "/hours", label: "Hours & leave", icon: "clock" },
    { href: "/library", label: "Library", icon: "book" },
  ],
  admin: [
    { href: "/", label: "Overview", icon: "home" },
    { href: "/clinic", label: "Attention", icon: "alert" },
    { href: "/chats", label: "Chats", icon: "chat" },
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
export function SignOutButton({ className = "", label = "Sign out" }: { className?: string; label?: string }) {
  const signOut = useSignOut({ mutation: { onSettled: () => window.location.assign("/") } });
  // This phone stops receiving at once. The server forgets it with the sign-in anyway, so signing out never waits long for it.
  const leave = () => void Promise.race([turnOffPush().catch(() => undefined), new Promise((r) => setTimeout(r, 1500))]).then(() => signOut.mutate());
  return (
    <button type="button" className={className} disabled={signOut.isPending} onClick={leave}>
      <Ico name="logout" size={18} />
      <span className="lbl">{label}</span>
    </button>
  );
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#FFB15C] to-accent-500 text-xl font-extrabold text-ink">K</span>
      <span className="lbl">
        <span className={`block text-[20px] font-extrabold leading-none tracking-tight ${dark ? "text-[#F7F5EF]" : "text-ink"}`}>Kynex</span>
        <span className="block text-xs font-semibold text-ink-faint">by QI Spine</span>
      </span>
    </span>
  );
}

/** Frame shared by every signed-in page. */
export function Shell({
  me,
  title,
  subtitle,
  children,
  back,
  aside,
  wide = false,
  prompt,
}: {
  me: Me;
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: Back;
  aside?: ReactNode;
  /** Use the full width (dashboards on a laptop). */
  wide?: boolean;
  /** Patients only: something Kynex says by itself on this page (the Home greeting). */
  prompt?: KynexPrompt | null;
}) {
  const [path] = useLocation();
  const patient = me.role === "patient";
  if (patient) {
    return (
      <PatientFrame me={me} path={path} title={title} subtitle={subtitle} back={back} aside={aside} prompt={prompt}>
        {children}
      </PatientFrame>
    );
  }
  const width = wide ? "max-w-6xl" : "max-w-4xl";
  return (
    <div className="min-h-dvh md:pl-[84px] lg:pl-[248px]">
      <SideMenu me={me} path={path} />
      <StaffPhoneHeader me={me} path={path} />
      <main className={`mx-auto flex ${width} flex-col gap-4 px-5 pb-32 pt-4 md:px-8 md:pb-12 md:pt-7`}>
        <TopBar
          title={title}
          subtitle={subtitle}
          back={back}
          right={
            <div className="flex items-center gap-2.5">
              {aside}
            </div>
          }
        />
        {children}
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ patients: the next look (version 3.2) */

const PATIENT_TABS: { href: string; en: string; hi: string; icon: NIcoName }[] = [
  { href: "/", en: "Home", hi: "होम", icon: "home" },
  { href: "/progress", en: "Progress", hi: "प्रगति", icon: "chart" },
  { href: "/care", en: "Care", hi: "देखभाल", icon: "heart" },
  { href: "/kin", en: "Kin", hi: "परिवार", icon: "users" },
];

/**
 * The patient app's frame, as approved on 11 Dec 2026: four tabs (Home, Progress, Care, Kin) in one pill at
 * the bottom of a phone with the name shown on the selected tab, a glass side rail on a computer, and the
 * one Kynex button fixed bottom right.
 */
function PatientFrame({
  me,
  path,
  title,
  subtitle,
  back,
  aside,
  prompt,
  children,
}: {
  me: Me;
  path: string;
  title: string;
  subtitle?: string;
  back?: Back;
  aside?: ReactNode;
  prompt?: KynexPrompt | null;
  children: ReactNode;
}) {
  const [lang] = useLang();
  const en = lang === "en";
  const bell = !!useNotifySettings()?.on;
  const initial = (me.displayName.trim()[0] ?? "K").toUpperCase();
  const backBtn = "nx-rb nx-g -ml-0.5";
  return (
    <div className="min-h-dvh lg:pl-[264px]">
      <aside className="nx-side nx-g">
        <Link href="/" className="nx-brand" aria-label="Kynex">
          Kyn<span>ex</span>
          <small>by QI Spine</small>
        </Link>
        <nav aria-label={en ? "Sections" : "अनुभाग"} className="flex flex-col gap-1">
          {PATIENT_TABS.map((t) => {
            const here = isHere(path, t.href);
            return (
              <Link key={t.href} href={t.href} data-tour={t.en} aria-current={here ? "page" : undefined} className={`nx-navi ${here ? "on" : ""}`}>
                <NIco name={t.icon} />
                {t[lang]}
              </Link>
            );
          })}
        </nav>
        <div className="flex-1" />
        <Link href="/account" data-tour="account" aria-current={isHere(path, "/account") ? "page" : undefined} className={`nx-navi ${isHere(path, "/account") ? "on" : ""}`}>
          <NIco name="user" />
          {en ? "Account" : "खाता"}
        </Link>
      </aside>
      <main className="nx-page mx-auto flex max-w-[980px] flex-col gap-3 px-4 pb-32 pt-5 lg:px-9 lg:pb-12 lg:pt-8">
        <div className="flex min-h-[46px] items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {back?.onClick && (
              <button type="button" onClick={back.onClick} aria-label={back.label} className={backBtn}>
                <NIco name="back" />
              </button>
            )}
            {back?.href && (
              <Link href={back.href} aria-label={back.label} className={backBtn}>
                <NIco name="back" />
              </Link>
            )}
            <div className="min-w-0 flex-1">
              {subtitle && <p className="nx-date">{subtitle}</p>}
              <h1 className={back ? "truncate text-[22px] font-medium tracking-tight" : `nx-h1 mt-1 ${bell && path === "/" ? "nt-home" : ""}`}>{title}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            {aside}
            {!back && <Bell />}
            {!back && (
              <Link href="/account" aria-label={en ? "Account" : "खाता"} data-tour="account" className="nx-av lg:hidden">
                {initial}
              </Link>
            )}
          </div>
        </div>
        {children}
      </main>
      <nav aria-label={en ? "Sections" : "अनुभाग"} className="nx-tabs">
        <div className="nx-tabpill nx-g">
          {PATIENT_TABS.map((t) => {
            const here = isHere(path, t.href);
            return (
              <Link key={t.href} href={t.href} data-tour={t.en} aria-current={here ? "page" : undefined} aria-label={t[lang]} className={`nx-tab ${here ? "on" : ""}`}>
                <NIco name={t.icon} />
                <span>{t[lang]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <KynexAI lang={lang} prompt={prompt} />
    </div>
  );
}

/** Where the top-left back arrow goes: another page, or a step back within the same page. */
export type Back = { label: string } & ({ href: string; onClick?: never } | { onClick: () => void; href?: never });

const BACK_CLS = "-ml-1 grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white active:bg-cream";

function TopBar({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: Back; right?: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center gap-3">
      {back?.onClick && (
        <button type="button" onClick={back.onClick} aria-label={back.label} className={BACK_CLS}>
          <Ico name="back" />
        </button>
      )}
      {back?.href && (
        <Link href={back.href} aria-label={back.label} className={BACK_CLS}>
          <Ico name="back" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        {subtitle && <p className="truncate text-[13px] font-medium text-ink-soft">{subtitle}</p>}
        <h1 className={`truncate font-bold tracking-[-0.025em] ${back ? "text-lg md:text-2xl" : "text-[23px] md:text-[28px]"}`}>{title}</h1>
      </div>
      {right}
    </div>
  );
}

/** PC: 248px side menu with labels. Tablet: 84px icon rail. Hidden on phones. */
function SideMenu({ me, path }: { me: Me; path: string }) {
  const patient = me.role === "patient";
  const item = (here: boolean) =>
    `flex h-[50px] items-center gap-3 rounded-[15px] px-3.5 text-[15.5px] font-semibold md:justify-center md:px-0 lg:justify-start lg:px-3.5 ${here ? "bg-accent-100 text-accent-700" : "text-ink-soft hover:bg-white"}`;
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[84px] flex-col gap-1 border-r border-line bg-[rgba(255,255,255,.6)] px-3 py-5 backdrop-blur md:flex lg:w-[248px] lg:px-4 md:[&_.lbl]:hidden lg:[&_.lbl]:inline">
      <Link href="/" aria-label="Home" className="mb-5 flex justify-center px-0 lg:justify-start lg:px-2">
        <Logo />
      </Link>
      <nav aria-label="Sections" className="flex flex-col gap-1">
        {NAV[me.role].map((n) => {
          const here = isHere(path, n.href);
          return (
            <Link key={n.href} href={n.href} data-tour={n.label} aria-current={here ? "page" : undefined} title={n.label} className={item(here)}>
              <Ico name={n.icon} size={22} />
              <span className="lbl">{n.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="flex-1" />
      {patient ? (
        <Link href="/account" data-tour="account" aria-current={isHere(path, "/account") ? "page" : undefined} title="Account" className={item(isHere(path, "/account"))}>
          <Avatar name={me.displayName} size={30} />
          <span className="lbl">Account</span>
        </Link>
      ) : null}
      {patient ? (
        <SignOutButton className={`${item(false)} disabled:opacity-50`} />
      ) : (
        <>
          <div className="lbl mb-2 rounded-2xl border border-[#CFE7DA] bg-white p-3 text-[13px]">
            <span className="flex items-center gap-2 font-semibold">
              <i className="size-2.5 rounded-full bg-good shadow-[0_0_0_4px_rgba(15,122,79,.15)]" />
              {me.displayName}
            </span>
            <span className="mt-0.5 block text-ink-soft">
              {ROLE_LABEL[me.role]} · {me.clinic.name}
            </span>
          </div>
          <SignOutButton className={`${item(false)} disabled:opacity-50`} />
        </>
      )}
    </aside>
  );
}

/** Staff on phones: logo, sign out and a pill row of sections. */
function StaffPhoneHeader({ me, path }: { me: Me; path: string }) {
  return (
    <header className="border-b border-line bg-white/90 backdrop-blur md:hidden">
      <div className="flex items-center gap-3 px-5 py-3">
        <Logo />
        <div className="min-w-0 flex-1 text-right">
          <p className="truncate text-sm font-bold leading-tight">{me.displayName}</p>
          <p className="truncate text-xs text-ink-soft">{ROLE_LABEL[me.role]}</p>
        </div>
        <SignOutButton label="" className="grid size-10 place-items-center rounded-full border border-field text-ink-soft disabled:opacity-50" />
      </div>
      <nav aria-label="Sections" className="flex gap-1.5 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {NAV[me.role].map((n) => {
          const here = isHere(path, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={here ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold ${here ? "bg-accent-100 text-accent-700" : "text-ink-soft"}`}
            >
              <Ico name={n.icon} size={17} />
              {n.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

/** A white card with an optional heading. */
export function Card({ title, children, tone = "plain", className = "" }: { title?: string; children: ReactNode; tone?: "plain" | "brand"; className?: string }) {
  return (
    <section className={`${tone === "brand" ? "card-navy p-5" : "card p-5"} ${className}`}>
      {title && <h2 className="mb-1 text-[16.5px] font-semibold tracking-tight">{title}</h2>}
      {children}
    </section>
  );
}

/** Section heading between cards (V2 .h3 with margin). */
export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-2 flex items-center justify-between gap-3">
      <h2 className="text-[16.5px] font-semibold tracking-tight">{children}</h2>
      {right}
    </div>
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
