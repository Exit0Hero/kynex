import { getListNotificationsQueryKey, readNotifications, sendTestNotification, type Me, type NotificationItem } from "@kynex/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { NIco, type NIcoName } from "../../components/next/NIco.tsx";
import { HomeScreenSteps, TimePills } from "../../components/notify/parts.tsx";
import { Shell } from "../../components/Shell.tsx";
import { Loading } from "../../components/ui.tsx";
import { failed, must, ok } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { allowHere, arrivedText, clockText, pushHere, rangeText, rememberAsked, useNotificationList, useNotifySettings, useSaveNotify } from "../../lib/notify.ts";
import { Sheet } from "../PatientHome.tsx";

const ICON: Record<string, NIcoName> = {
  physio_message: "chat",
  visit_reminder: "cal",
  family_cheer: "users",
  report_ready: "file",
  service_offer: "pin",
  product_offer: "bag",
  product_suggested: "bag",
};

/** The list behind the bell (approved 26 Dec 2026). Opening it clears the count; the dots stay until the page is left. */
export function NotificationsPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const q = useNotificationList();
  const list = ok(q);
  const on = useNotifySettings()?.on;
  // What was new when the page was opened, so its dots do not vanish while the patient is reading.
  const fresh = useRef(new Set<string>());
  useEffect(() => {
    if (!list?.unread) return;
    for (const i of list.items) if (i.unread) fresh.current.add(i.id);
    void readNotifications({}).then(
      (res) => {
        if (res.status !== 200) return;
        qc.setQueryData(getListNotificationsQueryKey(), res);
        void (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => undefined);
      },
      () => undefined,
    );
  }, [list, qc]);

  const now = new Date();
  const groups = { today: [] as [NotificationItem, string][], week: [] as [NotificationItem, string][], earlier: [] as [NotificationItem, string][] };
  for (const i of list?.items ?? []) {
    const { group, text } = arrivedText(new Date(i.at), now, lang);
    groups[group].push([i, text]);
  }
  const LABEL = { today: en ? "Today" : "आज", week: en ? "This week" : "इस हफ़्ते", earlier: en ? "Earlier" : "इससे पहले" };
  return (
    <Shell me={me} title={en ? "Notifications" : "नोटिफ़िकेशन"} back={{ href: "/", label: en ? "Home" : "होम" }}>
      <div className="w-full max-w-[640px]">
        {!list && on !== false && (failed(q) ? <p className="text-bad">{failed(q)}</p> : <Loading />)}
        {(on === false || list?.items.length === 0) && <p className="nx-sub mt-4">{en ? "Nothing new yet." : "अभी कुछ नया नहीं है।"}</p>}
        {(["today", "week", "earlier"] as const).map(
          (g) =>
            groups[g].length > 0 && (
              <div key={g}>
                <p className="nx-lbl">{LABEL[g]}</p>
                <section className="card nx-list">
                  {groups[g].map(([i, when]) => {
                    const isNew = i.unread || fresh.current.has(i.id);
                    return (
                      <button key={i.id} type="button" className={`nx-row nt-item ${isNew ? "new" : ""}`} onClick={() => navigate(i.link)}>
                        <span className="chip">
                          <NIco name={ICON[i.kind] ?? "bell"} />
                        </span>
                        <span className="rl">
                          {i.group === "offers" && <span className="nt-tag mb-1">{en ? "Offer" : "ऑफ़र"}</span>}
                          <span className="block">{i.title}</span>
                          <small>{i.body}</small>
                        </span>
                        <time dateTime={i.at}>{when}</time>
                        {isNew && <span className="nt-dot" role="img" aria-label={en ? "New" : "नया"} />}
                      </button>
                    );
                  })}
                </section>
              </div>
            ),
        )}
      </div>
    </Shell>
  );
}

const QUIET_FROM = [20, 21, 22, 23].map((h) => h * 60);
const QUIET_TO = [6, 7, 8, 9].map((h) => h * 60);

/** Account > Notifications: separate switches (App updates since 28 Dec 2026), their exercise time and the quiet hours (approved 26 Dec 2026). */
export function NotificationSettingsPage({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const s = useNotifySettings();
  const { save, busy, error, setError } = useSaveNotify();
  const [sheet, setSheet] = useState<null | "time" | "quiet" | "home">(null);
  const [test, setTest] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const title = en ? "Notifications" : "नोटिफ़िकेशन";
  const back = { href: "/account", label: en ? "Account" : "खाता" };
  if (!s) {
    return (
      <Shell me={me} title={title} back={back}>
        <Loading />
      </Shell>
    );
  }
  const here = pushHere();

  const allow = () => {
    if (here === "add_to_home_screen") {
      rememberAsked();
      void save({ ask: "yes" });
      return setSheet("home");
    }
    setWorking(true);
    setError(null);
    allowHere(s.publicKey!)
      .then(
        () => (rememberAsked(), save({ ask: "yes" })),
        () => setError(en ? "This did not turn on. Check your connection and try again." : "यह चालू नहीं हुआ। कनेक्शन देखकर फिर कोशिश कीजिए।"),
      )
      .finally(() => setWorking(false));
  };
  const sendTest = async () => {
    setTest(null);
    const { outcome } = await must(sendTestNotification()).catch(() => ({ outcome: "failed" as const }));
    setTest(outcome === "sent" ? (en ? "Sent. It should arrive in a few seconds." : "भेज दिया। कुछ सेकंड में आ जाना चाहिए।") : en ? `Not sent (${outcome.replaceAll("_", " ")}).` : `नहीं गया (${outcome.replaceAll("_", " ")})।`);
  };

  const toggle = (name: string, note: string, isOn: boolean, change: (v: boolean) => void) => (
    <button type="button" role="switch" aria-checked={isOn} disabled={busy} className="nx-row nt-big" onClick={() => change(!isOn)}>
      <span className="rl">
        {name}
        <small>{note}</small>
      </span>
      <span className="nx-tog" aria-hidden />
    </button>
  );
  const row = (icon: NIcoName, name: string, value: string, onClick: () => void) => (
    <button type="button" className="nx-row nt-big" onClick={onClick}>
      <span className="chip">
        <NIco name={icon} />
      </span>
      <span className="rl">{name}</span>
      <span className="nt-val">{value}</span>
      <NIco name="chev" className="text-[#8a94a0]" />
    </button>
  );
  /** Why nothing would reach this phone or computer, and the button that helps when there is one. */
  const thisDevice =
    s.deviceSaved || !(s.care || s.updates || s.offers)
      ? null
      : !s.publicKey
        ? { text: en ? "Kynex cannot reach phones yet. New messages wait behind the bell." : "Kynex अभी फ़ोन पर मैसेज नहीं भेज सकता। नए मैसेज घंटी में मिलेंगे।", button: false }
        : here === "blocked"
          ? { text: en ? "Notifications are blocked in this device's own settings. Turn them on there, then come back." : "इस डिवाइस की सेटिंग्स में नोटिफ़िकेशन बंद हैं। वहाँ चालू करके वापस आइए।", button: false }
          : here === "unavailable"
            ? { text: en ? "This browser cannot show notifications. New messages wait behind the bell." : "यह ब्राउज़र नोटिफ़िकेशन नहीं दिखा सकता। नए मैसेज घंटी में मिलेंगे।", button: false }
            : { text: en ? "Not allowed on this device yet." : "इस डिवाइस पर अभी चालू नहीं है।", button: true };

  return (
    <Shell me={me} title={title} back={back}>
      <div className="w-full max-w-[640px]">
        {thisDevice && (
          <section className="card nx-card nt-offer mb-3">
            <p className="!mt-0">{thisDevice.text}</p>
            {thisDevice.button && (
              <div className="nt-two">
                <button type="button" className="nx-pb" disabled={working} onClick={allow}>
                  {en ? "Allow on this device" : "इस डिवाइस पर चालू करें"}
                </button>
              </div>
            )}
          </section>
        )}
        <section className="card nx-list">
          {toggle(en ? "Care reminders" : "केयर रिमाइंडर", en ? "Sessions, physio, visits, family" : "सेशन, फ़िज़ियो, विज़िट, परिवार", s.care, (care) => void save({ care }))}
          {s.care && row("clock", en ? "My exercise time" : "मेरी एक्सरसाइज़ का टाइम", s.reminderMinute === null ? (en ? "Choose" : "चुनिए") : clockText(s.reminderMinute, lang), () => setSheet("time"))}
          {(s.care || s.updates || s.offers) && row("moon", en ? "Quiet hours" : "साइलेंट टाइम", rangeText(s.quietStart, s.quietEnd, lang), () => setSheet("quiet"))}
        </section>
        {s.care && <p className="nt-note">{en ? "At most 3 a day. Physio messages and visits always come." : "दिन में ज़्यादा से ज़्यादा 3। फ़िज़ियो के मैसेज और विज़िट की याद हमेशा आएगी।"}</p>}
        <section className="card nx-list mt-4">
          {toggle(en ? "App updates" : "ऐप अपडेट", en ? "When something new is in Kynex" : "जब Kynex में कुछ नया हो", s.updates, (updates) => void save({ updates }))}
        </section>
        {s.offersAllowed && (
          <section className="card nx-list mt-4">
            {toggle(en ? "Offers from QI Spine" : "QI Spine के ऑफ़र", en ? "Services and products, at most one a week" : "सर्विस और प्रोडक्ट, हफ़्ते में ज़्यादा से ज़्यादा एक", s.offers, (offers) => void save({ offers }))}
          </section>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-bad">
            {error}
          </p>
        )}
        {me.testAccount && s.deviceSaved && (
          <section className="card nx-card mt-4">
            <p className="eyebrow">{en ? "Test account" : "टेस्ट अकाउंट"}</p>
            <button type="button" className="nx-sb mt-2" onClick={() => void sendTest()}>
              {en ? "Send me a test" : "मुझे टेस्ट भेजिए"}
            </button>
            {test && (
              <p role="status" className="nx-sub mt-2">
                {test}
              </p>
            )}
          </section>
        )}
      </div>
      {sheet === "home" && <HomeScreenSteps onClose={() => setSheet(null)} />}
      {sheet === "time" && (
        <Sheet onClose={() => setSheet(null)} label={en ? "My exercise time" : "मेरी एक्सरसाइज़ का टाइम"}>
          <h3>{en ? "When shall I remind you?" : "किस टाइम याद दिलाऊँ?"}</h3>
          <TimePills all value={s.reminderMinute} onPick={(reminderMinute) => void save({ reminderMinute }).then((done) => done && setSheet(null))} />
          <button type="button" className="nx-txtb" onClick={() => void save({ reminderMinute: null }).then((done) => done && setSheet(null))}>
            {en ? "No daily reminder" : "रोज़ की याद नहीं चाहिए"}
          </button>
        </Sheet>
      )}
      {sheet === "quiet" && (
        <Sheet onClose={() => setSheet(null)} label={en ? "Quiet hours" : "साइलेंट टाइम"}>
          <h3>{en ? "Quiet hours" : "साइलेंट टाइम"}</h3>
          <p className="nx-sub mt-1">{en ? "Messages wait until these hours are over." : "इस बीच आए मैसेज बाद में मिलेंगे।"}</p>
          {(
            [
              [en ? "From" : "कब से", QUIET_FROM, "quietStart"],
              [en ? "Until" : "कब तक", QUIET_TO, "quietEnd"],
            ] as const
          ).map(([label, choices, key]) => (
            <div key={key}>
              <p className="nx-lbl !mb-0">{label}</p>
              <div className="nt-times !my-2">
                {choices.map((m) => (
                  <button key={m} type="button" aria-pressed={s[key] === m} disabled={busy} onClick={() => void save({ [key]: m })}>
                    {clockText(m, lang)}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button type="button" className="nx-pb mt-4" onClick={() => setSheet(null)}>
            {en ? "Done" : "हो गया"}
          </button>
        </Sheet>
      )}
    </Shell>
  );
}
