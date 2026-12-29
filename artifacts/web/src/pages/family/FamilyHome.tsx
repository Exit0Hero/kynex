/**
 * What a family member sees (family pages approved 17 Dec 2026, D-104).
 * They sign in with their own mobile number. They see only what the patient allows: progress, session reports,
 * and sending a cheer. With no access, or a permission off, the server sends nothing about the patient, so the
 * screen shows a locked line instead.
 */
import { askToFollow, getGetFollowingQueryKey, sendFamilyCheer, useGetFollowing, useSignOut, type FollowingMember, type Me } from "@kynex/api-client-react";
import { useState } from "react";
import { Link } from "wouter";
import { LangSwitch } from "../../components/LangSwitch.tsx";
import { LockedRow, SoonRow, nameLabel, relationLabel, type Relation } from "../../components/next/KinParts.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Loading } from "../../components/ui.tsx";
import { failed, must, ok, useAction } from "../../lib/api.ts";
import { dateText } from "../../lib/format.ts";
import { useLang } from "../../lib/lang.ts";
import { cheerText } from "../patient/KinPages.tsx";

const CHEERS = ["Proud of you", "Keep going", "Well done today"] as const;

export function FamilyHome({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const q = useGetFollowing({ query: { queryKey: getGetFollowingQueryKey() } });
  const list = ok(q)?.following;
  const [chosen, setChosen] = useState<string | null>(null);
  const signOut = useSignOut({ mutation: { onSettled: () => window.location.assign("/") } });
  const current = list ? (list.length === 1 ? list[0] : list.find((f) => f.linkId === chosen)) : undefined;
  return (
    <div className="min-h-dvh">
      <main className="nx-page mx-auto flex max-w-[860px] flex-col gap-3 px-4 pb-16 pt-5 lg:px-8 lg:pt-8">
        <header className="flex items-center justify-between gap-3">
          <span className="nx-brand !m-0" aria-label="Kynex">
            Kyn<span>ex</span>
          </span>
          <div className="flex items-center gap-2">
            <LangSwitch />
            <button type="button" className="nx-rb nx-g" aria-label={en ? "Sign out" : "साइन आउट"} disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              <NIco name="logout" />
            </button>
          </div>
        </header>
        {!list ? (
          <Loading />
        ) : list.length === 0 ? (
          <div className="mt-10 text-center">
            <span className="nx-bigic mx-auto">
              <NIco name="lock" />
            </span>
            <h1 className="mt-5 text-head font-medium tracking-tight">{en ? "No one has added you yet" : "अभी किसी ने आपको नहीं जोड़ा"}</h1>
            <p className="nx-sub mx-auto mt-2 max-w-[320px]">{en ? `Hello ${me.displayName}. When someone adds you to follow their recovery, it will show here.` : `नमस्ते ${nameLabel(me.displayName, en)}। जब कोई आपको अपनी रिकवरी देखने के लिए जोड़ेगा, वह यहाँ दिखेगी।`}</p>
          </div>
        ) : !current ? (
          <>
            <h1 className="nx-h1 mt-1">{en ? "Who do you want to follow?" : "किसे देखना चाहते हैं?"}</h1>
            <section className="card nx-list">
              {list.map((f) => (
                <button key={f.linkId} type="button" className="nx-row" onClick={() => setChosen(f.linkId)}>
                  <span className="rl">
                    {en ? `${f.patientName}'s recovery` : `${f.patientName} की रिकवरी`}
                    <small>{en ? `You are their ${relationLabel(f.relation as Relation, true).toLowerCase()}` : `आप उनके ${relationLabel(f.relation as Relation, false)} हैं`}</small>
                  </span>
                  <NIco name="chev" className="text-[#8a94a0]" />
                </button>
              ))}
            </section>
          </>
        ) : (
          <Follow f={current} en={en} lang={lang} onBack={list.length > 1 ? () => setChosen(null) : undefined} />
        )}
        {failed(q) && <p role="alert" className="text-sm text-bad">{failed(q)}</p>}
      </main>
    </div>
  );
}

/**
 * One patient's recovery, as this family member sees it. `looking` is set when the patient opens it from their own Kin
 * to see what the person sees: nothing can be asked for, and a cheer can be sent only where `cheer` is given (test app).
 */
export function Follow({ f, en, lang, onBack, looking }: { f: FollowingMember; en: boolean; lang: "en" | "hi"; onBack?: () => void; looking?: { cheer?: (text: (typeof CHEERS)[number]) => Promise<unknown> } }) {
  const act = useAction();
  const [sent, setSent] = useState<string | null>(null);
  const relation = relationLabel(f.relation as Relation, en);
  const who = f.patientName;
  const back = onBack && (
    <button type="button" className="nx-sub self-start underline" onClick={onBack}>
      {en ? "All people I follow" : "मैं जिन्हें देखता हूँ"}
    </button>
  );

  // No access: nothing of the patient's recovery was sent. They can ask.
  if (!f.access) {
    return (
      <div className="mt-6 text-center">
        {back}
        <span className="nx-bigic mx-auto mt-4">
          <NIco name="lock" />
        </span>
        <h1 className="mx-auto mt-5 max-w-[360px] text-head font-medium leading-tight tracking-tight">
          {en ? `${who} has not shared their recovery with you yet` : `${who} ने अपनी रिकवरी अभी आपके साथ साझा नहीं की`}
        </h1>
        <p className="nx-sub mx-auto mt-2 max-w-[340px]">
          {looking
            ? en
              ? `Nothing of their recovery is shown until ${who} says yes.`
              : `जब तक ${who} हाँ नहीं कहते, उनकी रिकवरी का कुछ नहीं दिखता।`
            : f.requested
            ? en
              ? `Your request is with ${who}. They will see it in their Kin list and can say yes or no.`
              : `आपका अनुरोध ${who} के पास है। वे उसे अपनी Kin लिस्ट में देखकर हाँ या ना कह सकते हैं।`
            : en
              ? `You can ask ${who} to share their progress with you. They decide.`
              : `आप ${who} से अपनी प्रगति साझा करने को कह सकते हैं। फ़ैसला उनका है।`}
        </p>
        {!looking && (
          <div className="mx-auto mt-6 max-w-[340px]">
            <button type="button" className="nx-pb" disabled={f.requested || act.busy} onClick={() => void act.run(() => must(askToFollow(f.linkId)))}>
              {f.requested ? (en ? "Request sent" : "अनुरोध भेज दिया") : en ? `Ask ${who} to share` : `${who} से साझा करने को कहें`}
            </button>
            <p className="nx-sub mt-3 !text-note">{en ? `Nothing of their recovery is shown until ${who} says yes.` : `जब तक ${who} हाँ नहीं कहते, उनकी रिकवरी का कुछ नहीं दिखता।`}</p>
            {act.error && <p role="alert" className="mt-2 text-sm text-bad">{act.error}</p>}
          </div>
        )}
      </div>
    );
  }

  const p = f.progress;
  const pain = p && p.painLatest !== null ? p : null;
  const trend =
    pain && pain.painFirst !== null
      ? pain.painLatest! < pain.painFirst
        ? en ? `Down from ${pain.painFirst} at the start` : `शुरू में ${pain.painFirst} था, अब कम`
        : pain.painLatest! > pain.painFirst
          ? en ? `Up from ${pain.painFirst} at the start` : `शुरू में ${pain.painFirst} था, अब ज़्यादा`
          : en ? "The same as at the start" : "शुरू जितना ही"
      : "";
  return (
    <>
      {back}
      <div>
        <h1 className="nx-h1 mt-1">{en ? `${who}'s recovery` : `${who} की रिकवरी`}</h1>
        <p className="nx-sub">{en ? `You are following as ${who}'s ${relation.toLowerCase()}, ${f.memberName}` : `आप ${who} के ${relation} ${nameLabel(f.memberName, en)} के रूप में देख रहे हैं`}</p>
      </div>
      <div className="nx-cols">
        <div>
          {p ? (
            <>
              <section className="card nx-card">
                <p className="nx-lbl !m-0 !mb-2">{en ? "Pain now" : "अभी दर्द"}</p>
                {pain ? (
                  <div className="flex items-baseline gap-3">
                    <b className="text-page font-light">{en ? `${pain.painLatest} of 10` : `10 में से ${pain.painLatest}`}</b>
                    <span className="nx-sub">{trend}</span>
                  </div>
                ) : (
                  <p className="nx-sub">{en ? "No sessions yet." : "अभी कोई सेशन नहीं हुआ।"}</p>
                )}
              </section>
              <section className="card nx-list mt-3">
                <div className="nx-row">
                  <span className="chip">
                    <NIco name="flame" />
                  </span>
                  <span className="rl">
                    {en ? `${p.streakDays} ${p.streakDays === 1 ? "day" : "days"} in a row` : `लगातार ${p.streakDays} दिन`}
                    <small>{en ? `${p.sessionsDone} sessions done in all` : `कुल ${p.sessionsDone} सेशन हो चुके`}</small>
                  </span>
                </div>
                <div className="nx-row">
                  <span className="chip">
                    <NIco name="check" />
                  </span>
                  <span className="rl">
                    {en ? `Today: ${p.todayDone} of ${p.todayPlanned} exercises done` : `आज: ${p.todayPlanned} में से ${p.todayDone} exercise हो गए`}
                    <small>{en ? "From their plan for today" : "आज की उनकी योजना से"}</small>
                  </span>
                </div>
              </section>
            </>
          ) : (
            <section className="card nx-list">
              <LockedRow icon={<NIco name="lock" />} title={en ? "Progress" : "प्रगति"} note={en ? `${who} has not shared this with you` : `${who} ने यह आपके साथ साझा नहीं किया`} />
            </section>
          )}
        </div>
        <div>
          <p className="nx-lbl !mt-1">{en ? "Session reports" : "सेशन रिपोर्ट"}</p>
          <section className="card nx-list">
            {f.reports === null ? (
              <LockedRow icon={<NIco name="lock" />} title={en ? "Session reports" : "सेशन रिपोर्ट"} note={en ? `${who} has not shared these with you` : `${who} ने ये आपके साथ साझा नहीं किए`} />
            ) : f.reports.length === 0 ? (
              <div className="nx-row">
                <span className="chip">
                  <NIco name="file" />
                </span>
                <span className="rl">{en ? "No sessions yet" : "अभी कोई सेशन नहीं"}</span>
              </div>
            ) : (
              f.reports.map((s) => (
                <div key={s.id} className="nx-row">
                  <span className="chip">
                    <NIco name="file" />
                  </span>
                  <span className="rl">
                    {dateText(s.startedAt, lang)}
                    <small>
                      {s.painBefore !== null && s.painAfter !== null ? `${en ? "Pain" : "दर्द"} ${s.painBefore} ${en ? "to" : "से"} ${s.painAfter} · ` : ""}
                      {en ? `${s.exercises} exercises done` : `${s.exercises} exercise हुए`}
                    </small>
                  </span>
                </div>
              ))
            )}
          </section>
          <p className="nx-lbl">{en ? "Watch live" : "लाइव देखें"}</p>
          <section className="card nx-list">
            <SoonRow en={en} title={en ? `Watch ${who} do a session` : `${who} का सेशन लाइव देखें`} note={en ? `Only when ${who} says yes, each time` : `सिर्फ़ तब, जब ${who} हर बार हाँ कहें`} />
          </section>
          <p className="nx-lbl">{en ? `Cheer ${who} on` : `${who} का हौसला बढ़ाएँ`}</p>
          {f.permissions.messages ? (
            <div className="nx-chips">
              {CHEERS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={act.busy || (looking && !looking.cheer)}
                  onClick={async () => {
                    const done = await act.run(() => (looking?.cheer ? looking.cheer(c) : must(sendFamilyCheer(f.linkId, { text: c }))));
                    if (done !== undefined) setSent(c);
                  }}
                >
                  {cheerText(c, en)}
                </button>
              ))}
            </div>
          ) : (
            <div className="nx-chips">
              <button type="button" disabled style={{ opacity: 0.5 }}>
                <NIco name="lock" />
                {en ? "Messages are off" : "संदेश बंद हैं"}
              </button>
            </div>
          )}
          {sent && (
            <p role="status" className="nx-sub mt-2">
              {en ? `Sent: “${sent}”` : `भेज दिया: “${cheerText(sent, false)}”`}
              {looking && (
                <>
                  {" · "}
                  <Link href="/kin" className="font-semibold text-ink underline">
                    {en ? "See it in my Kin" : "मेरे परिवार में देखें"}
                  </Link>
                </>
              )}
            </p>
          )}
          {act.error && <p role="alert" className="mt-2 text-sm text-bad">{act.error}</p>}
        </div>
      </div>
      <p className="nx-sub mt-2 text-center !text-note">{en ? `You see only what ${who} allows. They can change this at any time.` : `आप वही देखते हैं जो ${who} इजाज़त दें। वे इसे कभी भी बदल सकते हैं।`}</p>
    </>
  );
}
