/**
 * Kin, the patient's side (family pages approved 17 Dec 2026, D-104).
 * Every patient has six fixed places: spouse, son, daughter, mother, father, friend, with fixed Indian first names.
 * The patient gives or stops each person's access, and chooses what they can do: see progress, see session
 * reports, send messages. Nothing is shared until the patient says so.
 */
import { getGetMyFamilyQueryKey, thankFamilyCheer, updateFamilyMember, useGetMyFamily, type FamilyMember, type Me } from "@kynex/api-client-react";
import { useLayoutEffect, useState } from "react";
import { Link } from "wouter";
import { KinAvatar, PERMISSIONS, SoonRow, SwitchRow, nameLabel, relationLabel, type Relation } from "../../components/next/KinParts.tsx";
import { NIco } from "../../components/next/NIco.tsx";
import { Shell } from "../../components/Shell.tsx";
import { Loading } from "../../components/ui.tsx";
import { failed, must, ok, useAction } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { Sheet } from "../PatientHome.tsx";

/**
 * The video cheers made so far, one clip of each person's own, speaking to the camera, in seconds. English only for now
 * (also shown in Hindi). Not made yet: Arjun, Kamla and Vinod, so nothing is shown for them (never another person's clip).
 */
const CHEER_SECONDS: Record<string, number> = { sunita: 15, meera: 15, ananya: 8, rajesh: 8 };

/** Each family page opens at its top, so a new cheer or the first lines are never scrolled out of sight. */
export function useFromTop() {
  // Braces matter: newer Chrome returns a promise from scrollTo, which React would take for a clean-up function.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
}

/** This person's own video message can be shown: it exists, and the patient lets them send messages. */
const hasVideo = (m: FamilyMember) => m.access && m.permissions.messages && m.name.toLowerCase() in CHEER_SECONDS;

/** The line that opens a person's own video message. */
function VideoRow({ member, en, onClick }: { member: FamilyMember; en: boolean; onClick: () => void }) {
  const seconds = CHEER_SECONDS[member.name.toLowerCase()];
  return (
    <button type="button" className="nx-row" onClick={onClick}>
      <span className="chip">
        <NIco name="play" />
      </span>
      <span className="rl">
        {en ? `Video message from ${member.name}` : `${nameLabel(member.name, en)} का वीडियो संदेश`}
        <small>{en ? `${seconds} seconds · sample` : `${seconds} सेकंड · सैंपल`}</small>
      </span>
      <NIco name="chev" className="text-[#8a94a0]" />
    </button>
  );
}

/** A family person's own video cheer, played in a sheet. A sample made for the test app, not a message a real relative recorded. */
function CheerVideo({ member, en, onClose }: { member: FamilyMember; en: boolean; onClose: () => void }) {
  const key = member.name.toLowerCase();
  return (
    <Sheet onClose={onClose} label={en ? `Video from ${member.name}` : `${nameLabel(member.name, en)} का वीडियो`}>
      <h3 className="pr-10">{en ? `Video from ${member.name}` : `${nameLabel(member.name, en)} का वीडियो`}</h3>
      <video className="mt-3 w-full rounded-2xl bg-black" controls playsInline preload="metadata" poster={`/family-cheer/${key}.jpg`} src={`/family-cheer/${key}-cheer.mp4`} />
      <p className="nx-sub mt-2 !text-[13px]">{en ? "A sample clip for now. Video messages from your family are coming." : "अभी सिर्फ़ एक सैंपल क्लिप है। परिवार के वीडियो संदेश जल्द आ रहे हैं।"}</p>
      <button type="button" className="nx-sb mt-3" onClick={onClose}>
        {en ? "Close" : "बंद करें"}
      </button>
    </Sheet>
  );
}

/** The line under a person in the list: who they are and what they can do now. */
function kinText(m: FamilyMember, en: boolean): string {
  const who = relationLabel(m.relation as Relation, en);
  if (!m.access) return `${who} · ${en ? "no access" : "कोई पहुँच नहीं"}`;
  const sees = [m.permissions.progress && (en ? "progress" : "प्रगति"), m.permissions.reports && (en ? "reports" : "रिपोर्ट")].filter(Boolean);
  const parts = [
    sees.length ? `${en ? "sees" : "देख सकते हैं:"} ${sees.join(en ? " and " : " और ")}` : "",
    m.permissions.messages ? (en ? "can message" : "संदेश भेज सकते हैं") : "",
  ].filter(Boolean);
  return `${who} · ${parts.join(", ") || (en ? "has access, nothing shared yet" : "पहुँच है, अभी कुछ साझा नहीं")}`;
}

/** The Kin tab: cheers from the family, requests to answer, and the six people. */
export function KinPage({ me }: { me: Me }) {
  useFromTop();
  const [lang] = useLang();
  const en = lang === "en";
  // Looks again every few seconds while the page is open, so a cheer sent from another phone shows by itself.
  const q = useGetMyFamily({ query: { queryKey: getGetMyFamilyQueryKey(), refetchInterval: 8000 } });
  const kin = ok(q);
  const videos = kin?.members.filter(hasVideo) ?? [];
  const act = useAction();
  const [videoOf, setVideoOf] = useState<FamilyMember | null>(null);
  const requests = kin?.members.filter((m) => m.requested) ?? [];
  return (
    <Shell me={me} title={en ? "Kin" : "परिवार"}>
      <p className="nx-sub -mt-2">{en ? "Your family, with you in your recovery" : "आपकी रिकवरी में आपका परिवार साथ"}</p>
      {!kin ? (
        <Loading />
      ) : (
        <div className="nx-cols">
          <div>
            {requests.map((m) => (
              <section key={m.id} className="card nx-card mb-3" aria-label={en ? "Request" : "अनुरोध"}>
                <div className="flex items-center gap-3">
                  <KinAvatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <b className="block text-[16px] font-semibold">{en ? `${m.name} would like to see your progress` : `${nameLabel(m.name, en)} आपकी प्रगति देखना चाहते हैं`}</b>
                    <span className="nx-sub block !text-[13.5px]">{relationLabel(m.relation as Relation, en)}</span>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button type="button" className="nx-pb !min-h-[48px] !text-[15.5px]" disabled={act.busy} onClick={() => void act.run(() => must(updateFamilyMember(m.id, { access: true })))}>
                    {en ? "Allow" : "इजाज़त दें"}
                  </button>
                  <button type="button" className="nx-sb grey" disabled={act.busy} onClick={() => void act.run(() => must(updateFamilyMember(m.id, { dismissRequest: true })))}>
                    {en ? "Not now" : "अभी नहीं"}
                  </button>
                </div>
              </section>
            ))}
            <p className="nx-lbl !mt-1">{en ? "From your family" : "आपके परिवार से"}</p>
            <section className="card nx-list">
              {kin.cheers.length === 0 && videos.length === 0 ? (
                <div className="nx-row">
                  <span className="chip">
                    <NIco name="heart" />
                  </span>
                  <span className="rl">
                    {en ? "Nothing yet" : "अभी कुछ नहीं"}
                    <small>{en ? "Cheers from your family will show here." : "परिवार की शाबाशी यहाँ दिखेगी।"}</small>
                  </span>
                </div>
              ) : (
                kin.cheers.map((c) => (
                  <div key={c.id} className="nx-row">
                    <KinAvatar name={c.from} />
                    <span className="rl">
                      {en ? `${c.from} cheered you on` : `${nameLabel(c.from, en)} ने शाबाशी दी`}
                      <small>
                        “{cheerText(c.text, en)}” · {new Date(c.createdAt).toLocaleDateString(en ? "en-IN" : "hi-IN", { day: "numeric", month: "short" })}
                      </small>
                    </span>
                    {c.thanked ? (
                      <span className="text-[14px] text-ink-soft">{en ? "Thanked" : "शुक्रिया कहा"}</span>
                    ) : (
                      <button type="button" className="nx-cb" disabled={act.busy} onClick={() => void act.run(() => must(thankFamilyCheer(c.id)))}>
                        {en ? "Say thanks" : "शुक्रिया कहें"}
                      </button>
                    )}
                  </div>
                ))
              )}
              {videos.map((m) => (
                <VideoRow key={`video-${m.id}`} member={m} en={en} onClick={() => setVideoOf(m)} />
              ))}
            </section>
            {videoOf && <CheerVideo member={videoOf} en={en} onClose={() => setVideoOf(null)} />}
          </div>
          <div>
            <p className="nx-lbl !mt-1">{en ? "Your family" : "आपका परिवार"}</p>
            <section className="card nx-list">
              {kin.members.map((m) => (
                <Link key={m.id} href={`/kin/${m.id}`} className="nx-row" data-kin={m.slot}>
                  <KinAvatar name={m.name} />
                  <span className="rl">
                    {nameLabel(m.name, en)}
                    <small>{kinText(m, en)}</small>
                  </span>
                  {!m.access && <b className="text-[14px] font-semibold text-[#d9731a]">{en ? "Off" : "बंद"}</b>}
                  <NIco name="chev" className="text-[#8a94a0]" />
                </Link>
              ))}
            </section>
            <p className="nx-sub mx-1 mt-3 !text-[13px]">
              {en ? "Your family sees only what you allow. Tap a person to give or take away access, at any time." : "परिवार वही देखता है जो आप इजाज़त दें। किसी पर टैप करके आप कभी भी पहुँच दे या हटा सकते हैं।"}
            </p>
          </div>
        </div>
      )}
      {failed(q) && <p role="alert" className="text-sm text-bad">{failed(q)}</p>}
    </Shell>
  );
}

/** The cheers are a fixed list, so each has a Hindi line. */
export function cheerText(text: string, en: boolean): string {
  if (en) return text;
  return ({ "Proud of you": "आप पर गर्व है", "Keep going": "लगे रहिए", "Well done today": "आज बहुत अच्छा किया" } as Record<string, string>)[text] ?? text;
}

/** One person: give or stop access, and choose what they can do. */
export function KinMemberPage({ me, memberId }: { me: Me; memberId: string }) {
  useFromTop();
  const [lang] = useLang();
  const en = lang === "en";
  const q = useGetMyFamily({ query: { queryKey: getGetMyFamilyQueryKey() } });
  const member = ok(q)?.members.find((m) => m.id === memberId);
  const act = useAction();
  const [numberSheet, setNumberSheet] = useState(false);
  const [video, setVideo] = useState(false);
  // In the test app a person can be switched on without a number of their own: the patient opens their page from here.
  const numberFirst = !member?.maskedMobile && !me.testAccount;
  const change = (body: Parameters<typeof updateFamilyMember>[1]) => act.run(() => must(updateFamilyMember(memberId, body)));
  const title = member ? nameLabel(member.name, en) : en ? "Kin" : "परिवार";
  return (
    <Shell me={me} title={title} back={{ href: "/kin", label: en ? "Kin" : "परिवार" }}>
      {!member ? (
        q.isPending ? <Loading /> : <p className="text-ink-soft">{en ? "This person is not in your Kin." : "यह व्यक्ति आपके परिवार में नहीं है।"}</p>
      ) : (
        <div className="mx-auto flex w-full max-w-[560px] flex-col">
          <section className="card nx-card flex items-center gap-3.5">
            <KinAvatar name={member.name} size={56} />
            <div className="min-w-0 flex-1">
              <b className="block text-[18px] font-semibold">{nameLabel(member.name, en)}</b>
              <span className="nx-sub block">
                {relationLabel(member.relation as Relation, en)}
                {member.joined ? ` · ${en ? "has opened Kynex" : "Kynex खोल चुके हैं"}` : ""}
              </span>
            </div>
          </section>

          <section className="card nx-list mt-3">
            <Link href={`/kin/${member.id}/view`} className="nx-row">
              <span className="chip">
                <NIco name="eye" />
              </span>
              <span className="rl">
                {en ? `See what ${member.name} sees` : `${nameLabel(member.name, en)} को क्या दिखता है, देखें`}
                <small>{en ? `Open ${member.name}'s page` : `${nameLabel(member.name, en)} का पेज खोलें`}</small>
              </span>
              <NIco name="chev" className="text-[#8a94a0]" />
            </Link>
            {hasVideo(member) && <VideoRow member={member} en={en} onClick={() => setVideo(true)} />}
          </section>
          {video && <CheerVideo member={member} en={en} onClose={() => setVideo(false)} />}

          <p className="nx-lbl">{en ? "Mobile number" : "मोबाइल नंबर"}</p>
          <section className="card nx-list">
            <button type="button" className="nx-row" onClick={() => setNumberSheet(true)}>
              <span className="rl">
                {member.maskedMobile ?? (en ? "Add their number" : "उनका नंबर जोड़ें")}
                <small>{en ? `${member.name} signs in to Kynex with this number` : `${nameLabel(member.name, en)} इसी नंबर से Kynex खोलते हैं`}</small>
              </span>
              <NIco name="chev" className="text-[#8a94a0]" />
            </button>
          </section>

          <p className="nx-lbl">{en ? "Access" : "पहुँच"}</p>
          <section className="card nx-list">
            <SwitchRow
              title={member.access ? (en ? "Follows my recovery" : "मेरी रिकवरी देखते हैं") : en ? "Does not follow my recovery" : "मेरी रिकवरी नहीं देखते"}
              note={member.access ? (en ? "Turn off to stop all access" : "सारी पहुँच रोकने के लिए बंद करें") : en ? `Turn on to let ${member.name} see what you choose below` : `चालू करें, फिर नीचे चुनें कि ${nameLabel(member.name, en)} क्या देख सकें`}
              on={member.access}
              disabled={act.busy}
              onChange={(on) => {
                if (on && numberFirst) return setNumberSheet(true);
                void change({ access: on });
              }}
            />
          </section>

          {member.access ? (
            <>
              <p className="nx-lbl">{en ? `What ${member.name} can do` : `${nameLabel(member.name, en)} क्या कर सकते हैं`}</p>
              <section className="card nx-list">
                {PERMISSIONS.map((p) => (
                  <SwitchRow key={p.key} title={p[lang]} on={member.permissions[p.key]} disabled={act.busy} onChange={(on) => void change({ [p.key]: on })} />
                ))}
                <SoonRow en={en} title={en ? "Watch me live" : "मुझे लाइव देखें"} note={en ? "You will choose each time you start a session" : "हर बार सेशन शुरू करते समय आप चुनेंगे"} />
              </section>
            </>
          ) : (
            <p className="nx-sub mx-1 mt-3 !text-[13.5px]">
              {en ? `${member.name} sees nothing of your recovery until you turn this on.` : `जब तक आप चालू नहीं करते, ${nameLabel(member.name, en)} को आपकी रिकवरी का कुछ नहीं दिखता।`}
              {member.requested ? ` ${en ? `${member.name} has asked to see your progress.` : `${nameLabel(member.name, en)} ने आपकी प्रगति देखने को कहा है।`}` : ""}
            </p>
          )}
          <p className="nx-sub mx-1 mt-3 !text-[13.5px]">{en ? "Your messages with your physio are never shown to your family." : "फ़िज़ियो के साथ आपके संदेश परिवार को कभी नहीं दिखते।"}</p>

          <div className="mt-5">
            {member.access ? (
              <button type="button" className="nx-sb" disabled={act.busy} onClick={() => void change({ access: false })}>
                {en ? "Stop access" : "पहुँच रोकें"}
              </button>
            ) : (
              <button type="button" className="nx-pb" disabled={act.busy} onClick={() => (numberFirst ? setNumberSheet(true) : void change({ access: true }))}>
                {en ? "Give access" : "पहुँच दें"}
              </button>
            )}
          </div>
          {act.error && <p role="alert" className="mt-3 text-sm text-bad">{act.error}</p>}
          {numberSheet && (
            <NumberSheet
              en={en}
              name={nameLabel(member.name, en)}
              first={member.name}
              hasNumber={!!member.maskedMobile}
              giveAccess={!member.access}
              onClose={() => setNumberSheet(false)}
              onSave={async (mobile) => {
                const done = await change({ mobile, ...(member.access ? {} : { access: true }) });
                if (done !== undefined) setNumberSheet(false);
                return done !== undefined;
              }}
              error={act.error}
            />
          )}
        </div>
      )}
    </Shell>
  );
}

/** Asks for the person's mobile number, so they can open Kynex. */
function NumberSheet({
  en,
  name,
  first,
  hasNumber,
  giveAccess,
  onClose,
  onSave,
  error,
}: {
  en: boolean;
  name: string;
  first: string;
  hasNumber: boolean;
  giveAccess: boolean;
  onClose: () => void;
  onSave: (mobile: string) => Promise<boolean>;
  error: string | null;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet onClose={onClose} label={en ? `${first}'s mobile number` : `${name} का मोबाइल नंबर`}>
      <h3>{hasNumber ? (en ? `Change ${first}'s number` : `${name} का नंबर बदलें`) : en ? `${first}'s mobile number` : `${name} का मोबाइल नंबर`}</h3>
      <p className="nx-sub mt-1.5">
        {en ? `Kynex sends ${first} a 6-digit code on this number. ${first} sees only what you allow.` : `Kynex इस नंबर पर ${name} को 6 अंकों का कोड भेजता है। ${name} वही देखते हैं जो आप इजाज़त दें।`}
      </p>
      <label className="mt-3 block text-[13.5px] font-semibold" htmlFor="kin-mobile">
        {en ? "Mobile number" : "मोबाइल नंबर"}
      </label>
      <input id="kin-mobile" className="nx-fi" inputMode="tel" autoComplete="off" placeholder="98765 43210" value={value} onChange={(e) => setValue(e.target.value)} />
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      <button
        type="button"
        className="nx-pb mt-4"
        disabled={busy || value.replace(/\D/g, "").length < 10}
        onClick={async () => {
          setBusy(true);
          await onSave(value);
          setBusy(false);
        }}
      >
        {giveAccess ? (en ? "Save and give access" : "सेव करें और पहुँच दें") : en ? "Save" : "सेव करें"}
      </button>
      <button type="button" className="nx-sb grey mt-2.5" onClick={onClose}>
        {en ? "Not now" : "अभी नहीं"}
      </button>
    </Sheet>
  );
}
