import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addPage, agreeScans, capital, fetchScans, fileUrl, newReport, offerText, prepare, removeReport, reportName, reportNote, scansNotNow, SCANS_KEY, SCAN_TYPES, typeName, type Report, type Scans, type ScanType } from "../lib/scans.ts";
import { T, type Lang } from "../lib/signup12/words.ts";
import { useDetailed } from "../lib/detailed/api.ts";
import { useToured } from "../lib/use-toured.ts";
import { Sheet } from "../pages/PatientHome.tsx";
import { DetailedCard } from "./detailed/HomeCard.tsx";
import { NIco } from "./next/NIco.tsx";
import { LaterQuestion } from "./signup12/LaterQuestion.tsx";
import { VoiceMark } from "./VoiceMark.tsx";

/**
 * Adding scan reports (drawings approved by the project head on 24 Dec 2026, "the scan upload journey is perfect").
 * On Home, once the patient has said which scans or tests they have had, Kynex offers to add the reports: one short
 * page to agree to, which report it is, a photo or a file, and it is there. Afterwards it is all under Care.
 */
export const useScans = (enabled = true) => useQuery({ queryKey: SCANS_KEY, queryFn: fetchScans, staleTime: 60_000, retry: 0, enabled });

/**
 * Home's one card from Kynex. Until the detailed assessment is done or put off, it is that card and nothing else.
 * Otherwise the offer to add reports when there is one, or today's question.
 */
export function KynexAsks({ lang }: { lang: Lang }) {
  const en = lang === "en";
  const toured = useToured();
  const scans = useScans(toured).data;
  const qc = useQueryClient();
  /** "mine": the reports just added, until Done. "later": "Not now" was pressed. */
  const [card, setCard] = useState<null | "offer" | "mine" | "later">(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [error, setError] = useState(false);
  const detailed = useDetailed(toured).data;
  const waiting = detailed?.open && !detailed.done ? detailed : undefined;
  useEffect(() => {
    if (scans?.offer && card === null) setCard("offer");
  }, [scans?.offer, card]);

  if (!toured) return null;
  if (waiting && !waiting.putOff) return <DetailedCard state={waiting} lang={lang} />;
  if (!scans || card === null) return <LaterQuestion lang={lang} detailed={waiting} />;
  if (card === "later") {
    return (
      <section className="nx-g nx-s12-ask said" aria-live="polite">
        <span className="okc later">
          <NIco name="clock" />
        </span>
        <div>
          <b>{en ? "No problem." : "कोई बात नहीं।"}</b>
          <small>{en ? "You can add a report at any time from Care." : "आप देखभाल पेज से कभी भी रिपोर्ट जोड़ सकते हैं।"}</small>
        </div>
      </section>
    );
  }
  const mine = scans.reports.length > 0;
  const notNow = async () => {
    setError(false);
    try {
      qc.setQueryData(SCANS_KEY, await scansNotNow());
      setCard("later");
    } catch {
      setError(true);
    }
  };
  if (!mine && !scans.offer) return null;
  // The pop-ups stand beside the card, never inside it: the card's frosted glass would hold them in its own box.
  return (
    <>
    <section className="nx-g nx-s12-ask" aria-label={mine ? (en ? "Your reports" : "आपकी रिपोर्ट") : en ? "From Kynex" : "Kynex की तरफ़ से"}>
      <p className="lab">
        <VoiceMark mood="idle" className="size-[22px] shrink-0" />
        {mine ? (en ? "Your reports" : "आपकी रिपोर्ट") : en ? "From Kynex" : "Kynex की तरफ़ से"}
      </p>
      {mine ? (
        <>
          <Rows reports={scans.reports} lang={lang} onOpen={setOpen} />
          <div className="nx-scan2">
            <button type="button" className="nx-sb" onClick={() => setOpen({ step: "add" })}>
              <NIco name="file" />
              {en ? "Add another" : "एक और जोड़ें"}
            </button>
            <button type="button" className="nx-pb" onClick={() => setCard(null)}>
              {en ? "Done" : "हो गया"}
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className="!mb-1.5">{offerText(scans.offer!, lang)}</h3>
          <p className="nx-sub mb-3 text-[14.5px]">{en ? "Your physio can then read them before your next session." : "फिर आपके फ़िज़ियो अगले सेशन से पहले इन्हें पढ़ सकते हैं।"}</p>
          {error && <p className="mb-2 text-sm text-bad">{T.cantReach[lang]}</p>}
          <div className="nx-scan2">
            <button type="button" className="nx-pb" onClick={() => setOpen({ step: "add" })}>
              <NIco name="file" />
              {en ? "Add a report" : "रिपोर्ट जोड़ें"}
            </button>
            <button type="button" className="nx-sb" onClick={() => void notNow()}>
              {en ? "Not now" : "अभी नहीं"}
            </button>
          </div>
        </>
      )}
    </section>
    {open && (
      <ScanSheets
        scans={scans}
        lang={lang}
        open={open}
        onClose={() => {
          setOpen(null);
          setCard("mine");
        }}
      />
    )}
    </>
  );
}

/** Under Care: every report the patient has added, to open, add to or remove. */
export function CareScans({ lang, scans, onClose }: { lang: Lang; scans: Scans; onClose: () => void }) {
  const en = lang === "en";
  const [open, setOpen] = useState<Open | null>(scans.reports.length === 0 ? { step: "add" } : null);
  const none = scans.reports.length === 0;
  // The first report closed without adding one: there is no list to go back to.
  if (open) return <ScanSheets scans={scans} lang={lang} open={open} onClose={() => (none ? onClose() : setOpen(null))} />;
  return (
    <Sheet onClose={onClose} label={en ? "Your reports" : "आपकी रिपोर्ट"}>
      <X en={en} onClick={onClose} />
      <h3 className="pr-11">{en ? "Your reports" : "आपकी रिपोर्ट"}</h3>
      <div className="nx-scanl mt-3">
        <Rows reports={scans.reports} lang={lang} onOpen={setOpen} />
      </div>
      <div className="nx-scan2 mt-3">
        <button type="button" className="nx-sb" onClick={() => setOpen({ step: "add" })}>
          <NIco name="file" />
          {en ? "Add another" : "एक और जोड़ें"}
        </button>
        <button type="button" className="nx-pb" onClick={onClose}>
          {en ? "Done" : "हो गया"}
        </button>
      </div>
    </Sheet>
  );
}

export type Open = { step: "add" } | { step: "remove" | "view"; report: Report };

function X({ en, onClick }: { en: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={en ? "Close" : "बंद करें"} className="absolute right-3.5 top-3.5 grid size-10 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
      <NIco name="close" />
    </button>
  );
}

function FileRow({ r, lang, right, onOpen }: { r: Report; lang: Lang; right: ReactNode; onOpen?: () => void }) {
  const words = (
    <>
      <span className="fi">
        <NIco name="file" />
      </span>
      <span className="ft">
        <b>{capital(reportName(r.type, lang))}</b>
        <small>{reportNote(r, lang)}</small>
      </span>
    </>
  );
  return (
    <div className="nx-scanf">
      {onOpen ? (
        <button type="button" className="go" onClick={onOpen}>
          {words}
        </button>
      ) : (
        <span className="go">{words}</span>
      )}
      {right}
    </div>
  );
}

function Rows({ reports, lang, onOpen }: { reports: Report[]; lang: Lang; onOpen: (o: Open) => void }) {
  return (
    <>
      {reports.map((report) => (
        <FileRow
          key={report.id}
          r={report}
          lang={lang}
          onOpen={() => onOpen({ step: "view", report })}
          right={
            <button type="button" className="rm" aria-label={lang === "en" ? `Remove the ${reportName(report.type, lang)}` : `${reportName(report.type, lang)} हटाएँ`} onClick={() => onOpen({ step: "remove", report })}>
              <NIco name="bin" />
            </button>
          }
        />
      ))}
    </>
  );
}

/** The pop-ups: agree (once), which report, photo or file, added; and removing or opening one. */
export function ScanSheets({ scans, lang, open, onClose }: { scans: Scans; lang: Lang; open: Open; onClose: () => void }) {
  const en = lang === "en";
  const qc = useQueryClient();
  const [type, setType] = useState<ScanType | null>(null);
  /** The report being added, once its first page is in. */
  const [added, setAdded] = useState<string | null>(null);
  const [byPhoto, setByPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const photo = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const put = (s: Scans) => qc.setQueryData(SCANS_KEY, s);
  const close = () => !busy && onClose();

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      const m = (e as Error).message;
      setError(m === "PICTURE" ? (en ? "That picture can't be opened. Please choose a JPG, a PNG or a PDF." : "यह तस्वीर नहीं खुल रही। JPG, PNG या PDF चुनिए।") : en ? m : T.cantReach.hi);
    } finally {
      setBusy(false);
    }
  }
  /** Sends the files one after another, as the pages of one report. What was sent before a fault stays. */
  const send = (files: FileList | null, camera: boolean) => {
    const list = [...(files ?? [])];
    if (!type || list.length === 0) return;
    setByPhoto(camera);
    void run(async () => {
      let id = added;
      for (const f of list) {
        const ready = await prepare(f);
        const r = id ? await addPage(id, ready) : await newReport(type, ready);
        id = r.id;
        put(r.state);
        setAdded(r.id);
      }
    });
  };
  const inputs = (
    <>
      <input ref={photo} type="file" accept="image/*" capture="environment" hidden data-scan="photo" onChange={(e) => (send(e.target.files, true), (e.target.value = ""))} />
      <input ref={pick} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple hidden data-scan="file" onChange={(e) => (send(e.target.files, false), (e.target.value = ""))} />
    </>
  );
  const wrong = error && (
    <p role="alert" className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
      {error}
    </p>
  );
  const test = scans.testApp && <p className="nx-scant">{en ? "This is a test app. Please use a sample picture, not a real report." : "यह टेस्ट ऐप है। असली रिपोर्ट नहीं, कोई सैंपल तस्वीर इस्तेमाल कीजिए।"}</p>;

  if (open.step === "remove") {
    const name = reportName(open.report.type, lang);
    return (
      <Sheet onClose={close} label={en ? "Remove a report" : "रिपोर्ट हटाएँ"}>
        <h3>{en ? `Remove the ${name}?` : `${name} हटाएँ?`}</h3>
        <p className="nx-sub mt-2">{en ? "It will be taken away for you and for your care team." : "यह आपके लिए और आपकी देखभाल टीम के लिए हट जाएगी।"}</p>
        {wrong}
        <button type="button" className="nx-pb red mt-4" disabled={busy} onClick={() => void run(async () => (put(await removeReport(open.report.id)), onClose()))}>
          {en ? "Remove" : "हटाएँ"}
        </button>
        <button type="button" className="nx-sb mt-2.5" disabled={busy} onClick={close}>
          {en ? "Keep it" : "रहने दें"}
        </button>
      </Sheet>
    );
  }

  if (open.step === "view") {
    const r = open.report;
    return (
      <Sheet onClose={close} label={capital(reportName(r.type, lang))}>
        <X en={en} onClick={close} />
        <h3 className="pr-11">{capital(reportName(r.type, lang))}</h3>
        <div className="nx-scanv">
          {r.files.map((f) =>
            f.pdf ? (
              <a key={f.n} href={fileUrl(r.id, f.n)} target="_blank" rel="noopener" className="nx-sb">
                <NIco name="file" />
                {en ? "Open the PDF" : "PDF खोलें"}
              </a>
            ) : (
              <img key={f.n} src={fileUrl(r.id, f.n)} alt={en ? `Page ${f.n}` : `पेज ${f.n}`} />
            ),
          )}
        </div>
      </Sheet>
    );
  }

  if (!scans.agreed) {
    const points = [
      ["lock", en ? "It is kept privately by Kynex, for your care at QI Spine." : "Kynex इसे प्राइवेट रखता है, QI Spine में आपकी देखभाल के लिए।"],
      ["users", en ? "Only you and your care team can see it." : "इसे सिर्फ़ आप और आपकी देखभाल टीम देख सकते हैं।"],
      ["bin", en ? "You can remove it at any time." : "आप इसे कभी भी हटा सकते हैं।"],
    ] as const;
    return (
      <Sheet onClose={close} label={en ? "Before you add a report" : "रिपोर्ट जोड़ने से पहले"}>
        <X en={en} onClick={close} />
        <h3 className="pr-11">{en ? "Before you add a report" : "रिपोर्ट जोड़ने से पहले"}</h3>
        <div className="nx-scanp">
          {points.map(([icon, text]) => (
            <p key={icon}>
              <NIco name={icon} />
              <span>{text}</span>
            </p>
          ))}
        </div>
        {test}
        {wrong}
        <button type="button" className="nx-pb mt-4" disabled={busy} onClick={() => void run(async () => void put(await agreeScans()))}>
          {en ? "I agree. Continue" : "मैं सहमत हूँ। आगे बढ़ें"}
        </button>
        <button type="button" className="nx-txtb" disabled={busy} onClick={close}>
          {en ? "Not now" : "अभी नहीं"}
        </button>
      </Sheet>
    );
  }

  if (!type) {
    return (
      <Sheet onClose={close} label={en ? "Which report is this?" : "यह कौन सी रिपोर्ट है?"}>
        <X en={en} onClick={close} />
        <h3 className="pr-11">{en ? "Which report is this?" : "यह कौन सी रिपोर्ट है?"}</h3>
        <div className="nx-s12-col mt-3.5">
          {SCAN_TYPES.map((t) => (
            <button key={t} type="button" className="nx-s12-opt" onClick={() => setType(t)}>
              {typeName(t, lang)}
            </button>
          ))}
        </div>
      </Sheet>
    );
  }

  const now = added ? scans.reports.find((r) => r.id === added) : undefined;
  if (now) {
    return (
      <Sheet onClose={close} label={en ? "Added" : "जुड़ गई"}>
        <X en={en} onClick={close} />
        <h3 className="pr-11">{busy ? (en ? "Adding…" : "जुड़ रही है…") : en ? "Added" : "जुड़ गई"}</h3>
        <div className="mt-3" aria-live="polite">
          <FileRow
            r={now}
            lang={lang}
            right={
              <span className="ok">
                <NIco name="check" />
              </span>
            }
          />
        </div>
        {wrong}
        {inputs}
        {byPhoto && (
          <button type="button" className="nx-txtb" disabled={busy} onClick={() => photo.current?.click()}>
            {en ? "Add another page of this report" : "इसी रिपोर्ट का एक और पेज जोड़ें"}
          </button>
        )}
        <button type="button" className={`nx-pb ${byPhoto ? "" : "mt-4"}`} disabled={busy} onClick={() => (setAdded(null), setType(null), setError(""))}>
          <NIco name="file" />
          {en ? "Add another report" : "एक और रिपोर्ट जोड़ें"}
        </button>
        <button type="button" className="nx-sb mt-2.5" disabled={busy} onClick={close}>
          {en ? "Done" : "हो गया"}
        </button>
      </Sheet>
    );
  }

  return (
    <Sheet onClose={close} label={en ? "Add your report" : "रिपोर्ट जोड़ें"}>
      <X en={en} onClick={close} />
      <h3 className="pr-11">{en ? `Add your ${reportName(type, lang)}` : `अपनी ${reportName(type, lang)} जोड़ें`}</h3>
      {inputs}
      <div className="nx-scans">
        <button type="button" disabled={busy} onClick={() => photo.current?.click()}>
          <NIco name="cam" />
          <b>{en ? "Take a photo" : "फ़ोटो लें"}</b>
          <small>{en ? "Of each page" : "हर पेज की"}</small>
        </button>
        <button type="button" disabled={busy} onClick={() => pick.current?.click()}>
          <NIco name="file" />
          <b>{en ? "Choose a file" : "फ़ाइल चुनें"}</b>
          <small>{en ? "A PDF or a picture" : "PDF या तस्वीर"}</small>
        </button>
      </div>
      {wrong}
      <p className="nx-sub mt-3.5 text-center text-[13.5px]" aria-live="polite">
        {busy ? (en ? "Adding…" : "जुड़ रही है…") : en ? "Only you and your care team can see it." : "इसे सिर्फ़ आप और आपकी देखभाल टीम देख सकते हैं।"}
      </p>
      {test}
    </Sheet>
  );
}
