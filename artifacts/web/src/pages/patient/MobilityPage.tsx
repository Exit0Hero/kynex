import { getGetMyMobilityQueryKey, useGetMyMobility } from "@kynex/api-client-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { CvPage, CvTitleBar, useCalm } from "../../components/signup/parts.tsx";
import { Loading } from "../../components/ui.tsx";
import { failed, ok } from "../../lib/api.ts";
import { dateText, dayOf } from "../../lib/format.ts";
import { useMotionEngine } from "../../lib/engine.ts";
import { useLang } from "../../lib/lang.ts";
import { changeText, JOINT_NAME, JOINT_NOTE, mobilityPdfLines, mobilityReport, sideText, type Joint, type ReportRow } from "../../lib/mobility-report.ts";
import { prewarmResearchPose, warmPose } from "../../lib/pose.ts";
import { buildPdf, savePdf } from "../../lib/session-pdf.ts";
import { unlockSounds } from "../../lib/sounds.ts";

/** The mobility report, or what to know before the first test (drawing approved 31 Dec 2026, version 2). */
export function MobilityPage() {
  useCalm();
  const [lang] = useLang();
  const en = lang === "en";
  const [, navigate] = useLocation();
  const q = useGetMyMobility({ query: { queryKey: getGetMyMobilityQueryKey() } });
  const m = ok(q);
  // The tracker gets ready while the patient reads, not after they press Start. The camera stays off. With a report on
  // screen only the files load: the full set-up briefly blocks the page.
  const engine = useMotionEngine();
  /** The set-up blocks the page for some seconds, so the button says so instead of ignoring a press. */
  const [ready, setReady] = useState(false);
  const reading = m ? !m.tests.some((t) => t.status === "done") : null;
  useEffect(() => {
    if (engine && reading !== null) void (reading ? warmPose : prewarmResearchPose)(engine.switches).finally(() => setReady(true));
  }, [engine, reading]);
  const back = <CvTitleBar title={en ? "Mobility" : "मोबिलिटी"} en={en} onBack={() => navigate("/account")} />;
  if (!m) {
    return (
      <CvPage>
        {back}
        {failed(q) ? <p className="mt-6 text-bad">{failed(q)}</p> : <Loading />}
      </CvPage>
    );
  }
  const report = mobilityReport(m.tests, dayOf);
  const stopped = m.tests[0]?.status === "stopped";
  const start = (only?: string) => {
    unlockSounds();
    navigate(`/mobility/test${only ? `?only=${only}` : ""}`);
  };
  const stoppedNote = stopped && <p className="nx-sub mt-3">{en ? "You stopped the last test. Wait until the pain has settled, or ask your physio before you try again." : "पिछला टेस्ट आपने रोक दिया था। दर्द कम होने तक रुकिए, या फिर से करने से पहले अपने फ़िज़ियो से पूछिए।"}</p>;

  if (!report) {
    const tips = en
      ? ["Hold the phone for the neck. For the rest, prop it up and stand back until you show from head to feet.", "Wear clothes that show your knees and ankles.", "Keep a chair or wall within reach.", "Move only as far as is comfortable. Never push into pain."]
      : ["गर्दन के लिए फ़ोन हाथ में रख सकते हैं। बाकी के लिए फ़ोन टिकाइए और पीछे खड़े हों ताकि सिर से पैर तक दिखें।", "ऐसे कपड़े पहनिए जिनमें घुटने और टखने दिखें।", "पास में कुर्सी या दीवार रखिए।", "उतना ही हिलिए जितना आराम से हो। दर्द में ज़ोर मत लगाइए।"];
    return (
      <CvPage>
        {back}
        <h1 className="nx-q mt-4">{en ? "How far can you move comfortably?" : "आप आराम से कितना हिल सकते हैं?"}</h1>
        <p className="nx-sub mt-2">{en ? `The camera looks at your neck, shoulders${m.forwardBend ? ", hips" : ""} and ankles. Each movement is done three times.` : `कैमरा आपकी गर्दन, कंधे${m.forwardBend ? ", कूल्हे" : ""} और टखने देखेगा। हर मूवमेंट तीन बार।`}</p>
        {stoppedNote}
        <ul className="card mt-5 flex flex-col gap-3 p-5">
          {tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {!m.forwardBend && <p className="nx-sub mt-3">{en ? "Hips need a forward bend. Your physio decides if that is right for you." : "कूल्हों के लिए आगे झुकना पड़ता है। यह आपके लिए ठीक है या नहीं, आपके फ़िज़ियो तय करेंगे।"}</p>}
        <button type="button" className="nx-pb mt-6 disabled:opacity-60 lg:max-w-[420px]" disabled={!ready} onClick={() => start()}>
          {ready ? (en ? "Start the test" : "टेस्ट शुरू करें") : en ? "Getting the camera ready…" : "कैमरा तैयार हो रहा है…"}
        </button>
        {!ready && <p className="nx-sub mt-2">{en ? "The first time can take up to a minute." : "पहली बार एक मिनट तक लग सकता है।"}</p>}
      </CvPage>
    );
  }

  const joints = [...new Set(report.rows.map((r) => r.joint))];
  const missing = report.rows.some((r) => r.value === null);
  return (
    <CvPage>
      {back}
      <p className="nx-sub mt-4">
        {dateText(report.day, lang)}
        {report.baselineDay && (en ? ` · compared with ${dateText(report.baselineDay, lang)}` : ` · ${dateText(report.baselineDay, lang)} से तुलना`)}
      </p>
      <h1 className="nx-q mt-1">{report.baselineDay ? (en ? "Your mobility now" : "अब आपकी मोबिलिटी") : en ? "Your mobility baseline" : "आपकी शुरुआती मोबिलिटी"}</h1>
      <p className="nx-sub mt-1">{report.baselineDay ? (en ? "Change since your baseline." : "शुरुआत से अब तक का बदलाव।") : en ? "The furthest you moved comfortably today." : "आज आप आराम से सबसे ज़्यादा कितना हिले।"}</p>
      {stoppedNote}
      <div className="mt-4 grid gap-4 lg:grid-cols-[260px_1fr]">
        <section className="card p-4">
          <BodyDots rows={report.rows} en={en} />
          <p className="flex justify-center gap-4 text-note text-ink-soft">
            <span className="flex items-center gap-1.5">
              <i className="size-3 rounded-full border-[3px] border-[#28405d] bg-[#28405d]" />
              {en ? "Measured" : "नापा गया"}
            </span>
            {missing && (
              <span className="flex items-center gap-1.5">
                <i className="size-3 rounded-full border-[3px] border-[#28405d] bg-white" />
                {en ? "Not seen" : "नहीं दिखा"}
              </span>
            )}
          </p>
        </section>
        <div>
          <section className="card p-5">
            {joints.map((j, i) => (
              <div key={j} className={i ? "mt-3 border-t border-line pt-3" : ""}>
                <h2 className="font-semibold">{JOINT_NAME[j][lang]}</h2>
                {!report.baselineDay && <p className="text-note text-ink-soft">{JOINT_NOTE[j][lang]}</p>}
                {report.rows.filter((r) => r.joint === j).map((r) => (
                  <Row key={String(r.side)} r={r} en={en} again={() => start(`${j}${r.side && j !== "neck" ? `-${r.side}` : ""}`)} />
                ))}
              </div>
            ))}
          </section>
          <Link href="/" className="nx-pb mt-4">
            {en ? "Done" : "हो गया"}
          </Link>
          <button type="button" className="nx-sb mt-2" onClick={() => savePdf(buildPdf(mobilityPdfLines(report), "Private mobility report"), `Kynex-mobility-${report.day}.pdf`)}>
            {en ? "Save as PDF" : "PDF में सेव करें"}
          </button>
          <button type="button" className="mt-3 min-h-11 w-full text-center text-ink-soft underline" onClick={() => start()}>
            {en ? "Do the whole test again" : "पूरा टेस्ट फिर से करें"}
          </button>
        </div>
      </div>
      <p className="mt-3 text-note text-ink-soft">{en ? "Camera estimate, not a clinical measurement." : "कैमरे का अनुमान है, क्लिनिकल माप नहीं।"}</p>
    </CvPage>
  );
}

function Row({ r, en, again }: { r: ReportRow; en: boolean; again: () => void }) {
  const up = r.change.kind === "changed" && r.change.deg > 0;
  return (
    <div className="mt-1 flex min-h-11 items-center gap-3">
      {r.side && <span className="w-12 text-note text-ink-soft">{sideText(r.side, en)}</span>}
      {r.value === null ? (
        <>
          <span className="flex-1 text-ink-soft">{en ? "Not clearly seen" : "साफ़ नहीं दिखा"}</span>
          <button type="button" className="min-h-11 font-semibold text-[#b3540d]" onClick={again}>
            {en ? "Try again" : "फिर कोशिश करें"}
          </button>
        </>
      ) : (
        <>
          <b className="flex-1 text-[25px] font-semibold">{r.value}°</b>
          <span className={up ? "font-semibold text-[#2f7d51]" : "text-ink-soft"}>{changeText(r.change, en)}</span>
        </>
      )}
    </div>
  );
}

/** The body seen from the front (the patient's right is on the left of the drawing), one dot per measured place. */
function BodyDots({ rows, en }: { rows: ReportRow[]; en: boolean }) {
  const at: Record<Joint, [number, number][]> = { neck: [[93, 66], [67, 66]], shoulder: [[114, 86], [46, 86]], hip: [[80, 180], [80, 180]], ankle: [[98, 322], [62, 322]] };
  return (
    <svg viewBox="0 0 160 350" className="mx-auto h-[300px] lg:h-[400px]" aria-hidden="true">
      <g stroke="#c5d0de" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M62 88L62 170M98 88L98 170M80 88L80 170" strokeWidth="34" />
        <path d="M50 84L34 135L30 185M110 84L126 135L130 185" strokeWidth="17" />
        <path d="M66 180L64 250L62 322M94 180L96 250L98 322" strokeWidth="24" />
        <path d="M80 50L80 80" strokeWidth="18" />
      </g>
      <ellipse cx="80" cy="32" rx="18" ry="23" fill="#c5d0de" />
      <text x="10" y="38" fontSize="13" fill="#566170">{en ? "Right" : "दायाँ"}</text>
      <text x="116" y="38" fontSize="13" fill="#566170">{en ? "Left" : "बायाँ"}</text>
      {rows.map((r) => {
        const [cx, cy] = at[r.joint][r.side === "right" ? 1 : 0]!;
        return <circle key={`${r.joint}${r.side}`} cx={cx} cy={cy} r="7" fill={r.value === null ? "#fff" : "#28405d"} stroke="#28405d" strokeWidth="3" />;
      })}
    </svg>
  );
}
