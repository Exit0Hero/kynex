import type { Me } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Redirect, useLocation, useSearch } from "wouter";
import { BigTick, LinkRow, Price, QuietCard, StepPage, Sums, TestNote } from "../../components/shop/parts.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Shell } from "../../components/Shell.tsx";
import { Loading } from "../../components/ui.tsx";
import { DETAILED_PATH } from "../../lib/detailed/api.ts";
import { useLang } from "../../lib/lang.ts";
import { cancelPlan, keepPlan, PLAN_KEY, planOffered, ShopError, startPlan, usePlan, type PlanState, type Pretend } from "../../lib/shop/api.ts";
import { addMonths, allSet, cancelNote, countPayments, GETS, longDate, planOpenUntil, renews, T, thenEvery, type Lang } from "../../lib/shop/words.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { Sheet } from "../PatientHome.tsx";
import { PaymentRefused } from "./ShopPages.tsx";

/**
 * THE PLAN, for people with no centre near them (drawings approved 26 Dec 2026). It is offered once, after the 12
 * questions, the safety check and the first picture, and "Not now" always goes on to the detailed assessment. Later it
 * is found in Account. Centre patients never see it. While testing, nothing in the app is closed without one
 * (artifacts/api-server/src/shop/access.ts).
 *
 * No payment company is connected: "Start test plan" is the server's test step and takes nothing.
 */
export const PLAN_PATH = "/plan";
/** From the sign-up: whatever they choose, the detailed assessment comes next. */
export const PLAN_FIRST = `${PLAN_PATH}?next=detailed`;
const MY_PLAN = "/account/plan";
const problem = (e: unknown, lang: Lang) => (lang === "en" ? (e as Error).message : "कुछ गड़बड़ हुई। फिर कोशिश करें।");

function Bad({ children }: { children?: string }) {
  return children ? <p role="alert" className="mt-3 rounded-[22px] bg-bad-soft px-5 py-3 text-sm text-bad">{children}</p> : null;
}

/** What the steps share: the plans, the one picked, and where to go afterwards. */
function useSteps() {
  const [, navigate] = useLocation();
  const search = new URLSearchParams(useSearch());
  const first = search.get("next") === "detailed";
  const plan = usePlan();
  const picked = plan.data?.plans.find((p) => p.slug === search.get("plan")) ?? plan.data?.plans[0];
  const to = (path: string, slug = search.get("plan")) => {
    const q = new URLSearchParams({ ...(first ? { next: "detailed" } : {}), ...(slug ? { plan: slug } : {}) }).toString();
    navigate(`${PLAN_PATH}${path}${q ? `?${q}` : ""}`);
  };
  return { first, plan, picked, to, leave: () => navigate(first ? DETAILED_PATH : MY_PLAN), navigate };
}

/** Loading, a plan that is already open, or someone who is not offered one: the same on every step. */
function useGuard(s: ReturnType<typeof useSteps>, lang: Lang, touch?: boolean) {
  const d = s.plan.data;
  if (!d) return <StepPage lang={lang} touch={touch} onBack={s.leave}>{s.plan.isError ? <Bad>{problem(s.plan.error, lang)}</Bad> : <Loading />}</StepPage>;
  if (d.subscription && d.subscription.state !== "ended") return <Redirect to={MY_PLAN} replace />;
  if (!d.canBuy || !s.picked) return <Redirect to={s.first ? DETAILED_PATH : "/"} replace />;
  return null;
}

/** "What you get". */
export function PlanOffer() {
  const [lang] = useLang();
  const s = useSteps();
  const qc = useQueryClient();
  const due = s.plan.data?.offer;
  useEffect(() => {
    if (due) void planOffered().then(() => qc.setQueryData<PlanState>(PLAN_KEY, (p) => p && { ...p, offer: false }), () => {});
  }, [due, qc]);
  useTapPause("offer");
  const guard = useGuard(s, lang);
  if (guard) return guard;
  return (
    <StepPage
      title={T.atHome[lang]}
      lang={lang}
      onBack={s.first ? undefined : s.leave}
      foot={
        <>
          <button type="button" className="nx-pb" onClick={() => s.to("/choose")}>
            {T.seePlans[lang]}
          </button>
          <button type="button" className="nx-txtb" onClick={s.leave}>
            {T.notNow[lang]}
          </button>
        </>
      }
    >
      <h2 className="nx-q mt-3 whitespace-pre-line">{T.yourPlanAtHome[lang]}</h2>
      <section className="nx-g nx-list mt-3.5">
        {GETS.map((g) => (
          <LinkRow key={g.en} icon={g.icon} title={g[lang]} />
        ))}
      </section>
      <QuietCard icon="alert" title={T.report112[lang]} note={T.emergency[lang]} />
    </StepPage>
  );
}

export function PlanChoose() {
  const [lang] = useLang();
  const s = useSteps();
  const [slug, setSlug] = useState<string | null>(null);
  useTapPause("choose");
  const guard = useGuard(s, lang);
  if (guard) return guard;
  const picked = slug ?? s.picked!.slug;
  return (
    <StepPage
      title={T.choosePlan[lang]}
      lang={lang}
      onBack={() => s.to("")}
      foot={
        <>
          <button type="button" className="nx-pb" onClick={() => s.to("/check", picked)}>
            {T.goOn[lang]}
          </button>
          <button type="button" className="nx-txtb" onClick={s.leave}>
            {T.notNow[lang]}
          </button>
        </>
      }
    >
      <h2 id="sh-how" className="nx-q mt-3">
        {T.howPay[lang]}
      </h2>
      <div role="radiogroup" aria-labelledby="sh-how">
        {s.plan.data!.plans.map((p) => (
          <button key={p.slug} type="button" role="radio" aria-checked={picked === p.slug} className="nx-g sh-pl" onClick={() => setSlug(p.slug)}>
            <i aria-hidden>{picked === p.slug && <NIco name="check" size={16} />}</i>
            <span>
              {p.name[lang]}
              <small>{renews(p, lang)}</small>
            </span>
            <Price paise={p.pricePaise} lang={lang} />
          </button>
        ))}
      </div>
      <QuietCard icon="cal" title={T.cancelAnytime[lang]} note={T.keepUntil[lang]} />
    </StepPage>
  );
}

/** In the phone apps this becomes the store's own payment sheet. Today it is the test payment. Touch only. */
export function PlanCheck() {
  const [lang] = useLang();
  const s = useSteps();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refused, setRefused] = useState(false);
  useTapPause("check");
  const guard = useGuard(s, lang, true);
  // Once it is paid the plan is open: the page about to come must not be replaced by "My plan".
  if (guard && !busy) return guard;
  const p = s.picked;
  if (!p) return guard;
  const pay = async (pretend: Pretend) => {
    setBusy(true);
    setError("");
    setRefused(false);
    try {
      const now = await startPlan(p.slug, pretend);
      s.to("/started");
      qc.setQueryData(PLAN_KEY, now);
    } catch (e) {
      if (e instanceof ShopError && e.status === 402) setRefused(true);
      else setError(problem(e, lang));
      setBusy(false);
    }
  };
  return (
    <StepPage
      title={T.checkPlan[lang]}
      lang={lang}
      touch
      onBack={() => s.to("/choose")}
      foot={
        <>
          <button type="button" className="nx-pb" disabled={busy} onClick={() => void pay("paid")}>
            {T.startTest[lang]}
          </button>
          <button type="button" className="nx-txtb" disabled={busy} onClick={() => void pay("refused")}>
            {T.tryRefused[lang]}
          </button>
        </>
      }
    >
      <section className="nx-g nx-list mt-3">
        <div className="nx-row">
          <span className="rl">
            {T.atHome[lang]}
            <small>{p.name[lang]}</small>
          </span>
          <button type="button" className="sh-lk" onClick={() => s.to("/choose")}>
            {T.change[lang]}
          </button>
        </div>
      </section>
      <section className="nx-g nx-card mt-3">
        <Sums
          rows={[
            [T.today[lang], <Price key="n" paise={p.pricePaise} lang={lang} />],
            [T.nextPayment[lang], longDate(addMonths(new Date(), p.months), lang)],
            [thenEvery(p, lang), <Price key="t" paise={p.pricePaise} lang={lang} />],
          ]}
        />
      </section>
      <TestNote notice={s.plan.data!.notice} lang={lang} />
      <Bad>{error}</Bad>
      {refused && <PaymentRefused lang={lang} kept={T.notCharged[lang]} backText={T.backToPlans[lang]} onAgain={() => setRefused(false)} onBack={() => s.to("/choose")} />}
    </StepPage>
  );
}

export function PlanStarted({ me }: { me: Me }) {
  const [lang] = useLang();
  const s = useSteps();
  useTapPause("started");
  const sub = s.plan.data?.subscription;
  if (!sub) return s.plan.isPending ? <StepPage lang={lang}><Loading /></StepPage> : <Redirect to={PLAN_PATH} replace />;
  return (
    <StepPage
      lang={lang}
      foot={
        <button type="button" className="nx-pb" onClick={() => s.navigate(s.first ? DETAILED_PATH : "/")}>
          {s.first ? T.start[lang] : T.backToPlan[lang]}
        </button>
      }
    >
      <BigTick title={allSet(me.displayName.split(/\s+/)[0] ?? "", lang)} note={planOpenUntil(sub.paidUntil, lang)} />
      <TestNote notice={sub.test ? s.plan.data!.notice : null} lang={lang} />
    </StepPage>
  );
}

/** "My plan", in Account: the next payment first, and cancelling in plain sight. */
export function MyPlanPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const plan = usePlan();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const d = plan.data;
  const sub = d?.subscription;
  const run = async (work: () => Promise<PlanState>) => {
    setBusy(true);
    setError("");
    try {
      qc.setQueryData(PLAN_KEY, await work());
      setAsk(false);
    } catch (e) {
      setError(problem(e, lang));
    } finally {
      setBusy(false);
    }
  };
  // Someone seen at a centre has no plan to buy here.
  if (d && !sub && !d.canBuy) return <Redirect to="/account" replace />;
  const none = !!d && (!sub || sub.state === "ended");
  return (
    <Shell me={me} title={T.myPlan[lang]} back={{ href: "/account", label: lang === "en" ? "Account" : "खाता" }}>
      {!d ? (
        plan.isError ? <Bad>{problem(plan.error, lang)}</Bad> : <Loading />
      ) : (
        <div className="nx-cols">
          <div>
            <section className="nx-g nx-card">
              <p className="flex items-center justify-between gap-3">
                <b className="text-[17px] font-semibold">{none && !sub ? T.noPlan[lang] : T.atHome[lang]}</b>
                {sub && <span className={`sh-st ${sub.state === "active" ? "" : "off"}`}>{(sub.state === "active" ? T.active : sub.state === "cancelled" ? T.cancelled : T.ended)[lang]}</span>}
              </p>
              {sub && <p className="nx-sub">{sub.plan.name[lang]}</p>}
              {none && d.everythingOpen && <p className="nx-sub mt-1">{T.openInTest[lang]}</p>}
              {sub?.state === "active" && (
                <div className="mt-3">
                  <Sums
                    rows={[
                      [T.nextPayment[lang], longDate(sub.paidUntil, lang)],
                      [T.amount[lang], <Price key="a" paise={sub.plan.pricePaise} lang={lang} />],
                    ]}
                  />
                </div>
              )}
              {sub?.state === "cancelled" && (
                <>
                  <div className="mt-3">
                    <Sums rows={[[T.openUntil[lang], longDate(sub.paidUntil, lang)]]} />
                  </div>
                  <button type="button" className="nx-pb mt-4" disabled={busy} onClick={() => void run(keepPlan)}>
                    {T.keepPlan[lang]}
                  </button>
                </>
              )}
              {none && d.canBuy && (
                <button type="button" className="nx-pb mt-4" onClick={() => navigate(PLAN_PATH)}>
                  {T.seePlans[lang]}
                </button>
              )}
            </section>
            {sub?.test && <TestNote notice={d.notice} lang={lang} />}
          </div>
          <div>
            <section className="nx-g nx-list">
              {d.payments.length > 0 && <LinkRow icon="file" title={T.payments[lang]} note={countPayments(d.payments.length, d.payments.every((p) => p.test), lang)} />}
              <LinkRow icon="chat" href="/care/chat" title={T.askPlan[lang]} note={T.askPlanNote[lang]} />
            </section>
            {sub?.state === "cancelled" && <p className="mt-3 text-center text-[14px] text-ink-soft">{T.noMore[lang]}</p>}
            {sub?.state === "active" && (
              <button type="button" className="nx-txtb mt-1.5" onClick={() => setAsk(true)}>
                {T.cancelPlan[lang]}
              </button>
            )}
            {!ask && <Bad>{error}</Bad>}
          </div>
        </div>
      )}
      {ask && sub && (
        <Sheet onClose={() => setAsk(false)} label={T.cancelPlanQ[lang]}>
          <h3 className="text-center">{T.cancelPlanQ[lang]}</h3>
          <p className="nx-sub mt-1.5 text-center">{cancelNote(sub.paidUntil, d!.everythingOpen, lang)}</p>
          <Bad>{error}</Bad>
          <button type="button" className="nx-pb mt-5" disabled={busy} data-needs-yes onClick={() => void run(cancelPlan)}>
            {T.yesCancel[lang]}
          </button>
          <button type="button" className="nx-sb mt-2.5" onClick={() => setAsk(false)}>
            {T.keepPlan[lang]}
          </button>
        </Sheet>
      )}
    </Shell>
  );
}
