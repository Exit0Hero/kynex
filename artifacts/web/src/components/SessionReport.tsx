import { getGetMotionTrackQueryKey, useGetMotionTrack, type ReportExercise, type SessionReport } from "@kynex/api-client-react";
import { targetSourceText } from "../lib/target-source.ts";
import { outcomeSummary, outcomeText, repNote } from "../lib/rep-outcome.ts";
import { findExercise, getExercise, SKELETON, type Side } from "@kynex/motion";
import { consistencyOf } from "@kynex/motion-experimental";
import { useEffect, useMemo, useRef, useState } from "react";
import { ok } from "../lib/api.ts";
import { dateText, timeText, valueText } from "../lib/format.ts";
import { decodeTrack } from "../lib/track.ts";
import { getVideo, outlineAt, playbackSegments, type StoredVideo } from "../lib/videos.ts";
import { clock, momentAt, momentsOf, seekFor, type Moment } from "../lib/recap.ts";
import { RepChart } from "./Charts.tsx";
import { FigurePlayer, type Mark } from "./Figure.tsx";
import { MeasurementDetail } from "./MeasurementDetail.tsx";
import type { SavedMeasurement } from "../lib/measurement-report.ts";
import { Badge, Button, feelingWord } from "./ui.tsx";
import { unconfirmedLines } from "../lib/unconfirmed.ts";

type Lang = "en" | "hi";
const W = (en: string, hi: string) => ({ en, hi });
const T = {
  full: W("Complete reps", "पूरे हुए"),
  partial: W("Not complete", "अधूरे"),
  holds: W("Holds", "होल्ड"),
  score: W("Form score", "फ़ॉर्म स्कोर"),
  problems: W("Form problems", "फ़ॉर्म की गलतियाँ"),
  pain: W("Pain before → after", "दर्द पहले → बाद में"),
  best: W("Best range", "सबसे अच्छी रेंज"),
  last: W("last time", "पिछली बार"),
  feeling: W("How it felt", "कैसा लगा"),
  seen: W("Camera could see you", "कैमरे को दिखे"),
  problemReps: W("Reps with a form problem", "जिनमें फ़ॉर्म की गलती थी"),
  see: W("See it", "देखिए"),
  video: W("Watch my video", "मेरा वीडियो देखिए"),
  hide: W("Hide video", "वीडियो छिपाइए"),
  noVideo: W("The video is only on the phone used for this session.", "वीडियो केवल उसी फ़ोन पर है जिससे यह सेशन किया गया।"),
  manual: W("Counted by tapping (no camera)", "टैप करके गिना (कैमरा नहीं)"),
  skipped: W("Skipped", "छोड़ा गया"),
  stopped: W("Stopped part-way", "बीच में रोका"),
  longest: W("Longest hold", "सबसे लंबा होल्ड"),
  feedback: W("Patient feedback", "मरीज़ की प्रतिक्रिया"),
  myFeedback: W("Your feedback", "आपकी प्रतिक्रिया"),
  comment: W("Comment on the session", "सेशन पर टिप्पणी"),
};

const FEEDBACK_WORDS: Record<string, { en: string; hi: string }> = {
  unclear: W("Didn't understand the exercise", "व्यायाम समझ नहीं आया"),
  "not-counted": W("The app didn't count properly", "ऐप ने ठीक से नहीं गिना"),
  "not-seen": W("The camera couldn't see me", "कैमरा मुझे नहीं देख पाया"),
  hurt: W("It hurt", "दर्द हुआ"),
  "too-easy": W("Too easy", "बहुत आसान"),
  "too-hard": W("Too hard", "बहुत कठिन"),
  "held-support": W("Held on to something", "सहारा लिया"),
};

const SESSION_STATUS: Record<SessionReport["status"], { en: string; hi: string; tone: "good" | "warn" | "bad" | "brand" }> = {
  completed: { en: "Completed", hi: "पूरा हुआ", tone: "good" },
  stopped: { en: "Stopped early", hi: "बीच में रोका", tone: "warn" },
  "red-flag": { en: "Stopped at the check-in", hi: "जाँच पर रोका", tone: "bad" },
  "in-progress": { en: "In progress", hi: "चल रहा है", tone: "brand" },
};

/** The joints to show in red for a form problem. */
function faultJoints(slug: string, faultIds: string[], side: Side | null): number[] {
  const def = getExercise(slug);
  if (!def) return [];
  const s: Side = side ?? "left";
  return [
    ...new Set(
      faultIds.flatMap((id) => {
        const rule = def.faults.find((f) => f.id === id);
        return rule?.uses ? rule.uses(s) : def.required(s);
      }),
    ),
  ];
}

/** Why a rep didn't count: reached the end but not held long enough, or not far enough. */
function shortReason(slug: string, r: { progress: number; heldMs: number }, lang: Lang): { key: "hold" | "range"; text: string } {
  const def = getExercise(slug);
  const holdMs = def?.reps?.holdMs ?? 0;
  if (r.progress >= 0.85 && holdMs > 0) {
    return {
      key: "hold",
      text: lang === "en" ? `not held long enough (${(r.heldMs / 1000).toFixed(1)} of ${holdMs / 1000} s)` : `काफ़ी देर नहीं रोका (${(r.heldMs / 1000).toFixed(1)} / ${holdMs / 1000} सेकंड)`,
    };
  }
  return { key: "range", text: lang === "en" ? `not far enough (${Math.round(r.progress * 100)}% of the target)` : `पूरा नहीं पहुँचे (लक्ष्य का ${Math.round(r.progress * 100)}%)` };
}

/** Camera remediation FIX-11 / FIX-12: what the camera observed (observations, not measurements). */
const observationText = (r: { observations?: { support?: string; source?: string } }, lang: Lang) =>
  `${r.observations?.support === "possible" ? (lang === "en" ? " · possible support use seen" : " · शायद सहारा लिया") : ""}${r.observations?.source === "proxy" ? (lang === "en" ? " · measured from the ankle (feet not clearly seen)" : " · टखने से नापा गया") : ""}`;
const faultText = (slug: string, ids: string[], lang: Lang) => ids.map((id) => getExercise(slug)?.faults.find((f) => f.id === id)?.message[lang] ?? id).join("; ");

/** Reps and holds as marks on the replay timeline. */
export function marksOf(e: ReportExercise, lang: Lang): Mark[] {
  const slug = e.exercise.slug;
  const reps = e.reps.map((r, i) => ({
    startMs: r.startMs,
    endMs: r.endMs,
    tone: r.faults.length ? ("problem" as const) : r.full ? ("good" as const) : ("partial" as const),
    label: `${lang === "en" ? "Rep" : "बार"} ${i + 1}${r.side ? ` (${r.side})` : ""}${r.faults.length ? `: ${faultText(slug, r.faults, lang)}` : ""}${r.full ? "" : `${r.faults.length ? ";" : ":"} ${lang === "en" ? "didn't count, " : "गिना नहीं गया, "}${shortReason(slug, r, lang).text}`}${observationText(r, lang)}`,
    joints: faultJoints(slug, r.faults, r.side),
  }));
  const holds = e.holds.map((h, i) => ({
    startMs: h.startMs,
    endMs: h.endMs,
    tone: h.faults.length ? ("problem" as const) : h.completed ? ("good" as const) : ("partial" as const),
    label: `${lang === "en" ? "Hold" : "होल्ड"} ${i + 1} (${h.seconds} s)${h.faults.length ? `: ${faultText(slug, h.faults, lang)}` : ""}`,
    joints: faultJoints(slug, h.faults, h.side),
  }));
  return [...reps, ...holds];
}

/** showCapture (test accounts only, Phase 1.8): one line per exercise with the engine, versions and tracking losses. */
export function SessionReportView({ report, lang, viewer, showCapture = false }: { report: SessionReport; lang: Lang; viewer: "patient" | "doctor"; showCapture?: boolean }) {
  const st = SESSION_STATUS[report.status];
  const t = report.totals;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-ink-soft">
          {dateText(report.startedAt, lang)}, {timeText(report.startedAt, lang)}
        </p>
        <Badge tone={st.tone}>{st[lang]}</Badge>
        {report.review && <Badge tone="good">{lang === "en" ? `Reviewed by ${report.review.byName ?? "the doctor"}` : "डॉक्टर ने देखा"}</Badge>}
      </div>
      {report.checkIn?.redFlags.length ? (
        <p className="rounded-xl bg-bad-soft p-3 text-sm text-bad">
          {lang === "en"
            ? "The session was stopped at the check-in because of a warning sign. The clinic has been told."
            : "चेतावनी के संकेत के कारण सेशन जाँच पर ही रोक दिया गया। क्लिनिक को बता दिया गया है।"}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Tile label={T.full[lang]} value={t.repsFull} />
        <Tile label={T.partial[lang]} value={t.repsPartial} />
        <Tile label={T.holds[lang]} value={t.holds} />
        <Tile label={T.score[lang]} value={t.quality ?? "–"} />
        <Tile label={T.pain[lang]} value={`${report.checkIn?.pain ?? "–"} → ${report.painAfter ?? "–"}`} />
      </div>
      {report.comment && (
        <p className="rounded-xl bg-brand-50 p-3 text-sm">
          <b>{viewer === "doctor" ? T.comment[lang] : T.myFeedback[lang]}:</b> "{report.comment}"
        </p>
      )}
      {report.review?.note && (
        <p className="rounded-xl bg-good-soft p-3 text-sm">
          <b>{lang === "en" ? "Doctor's note:" : "डॉक्टर का नोट:"}</b> {report.review.note}
        </p>
      )}
      {report.exercises.map((e) => (
        <ExerciseResult key={e.id} e={e} lang={lang} viewer={viewer} showCapture={showCapture} />
      ))}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-white p-3 shadow-soft">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function ExerciseResult({ e, lang, viewer, showCapture = false }: { e: ReportExercise; lang: Lang; viewer: "patient" | "doctor"; showCapture?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const [showVideo, setShowVideo] = useState(false);
  const trackQ = useGetMotionTrack(e.id, { query: { queryKey: getGetMotionTrackQueryKey(e.id), enabled: e.hasTrack, staleTime: Infinity } });
  const raw = ok(trackQ);
  const track = useMemo(() => (raw ? decodeTrack(raw) : null), [raw]);
  const marks = useMemo(() => marksOf(e, lang), [e, lang]);
  // Report v2 (approved 31 Dec 2026): only for sessions that saved the Sprint 3 measurement block (test switch).
  const measurement = e.mode === "camera" ? ((e as { measurement?: SavedMeasurement }).measurement ?? null) : null;
  const detail = measurement && track ? <MeasurementDetail e={e} m={measurement} track={track} marks={marks} /> : null;
  const problems = marks.map((m, i) => ({ m, i })).filter(({ m }) => m.tone === "problem");
  const def = findExercise(e.exercise.slug);
  const lowerIsBetter = e.target.goal !== null && e.target.rest !== null && e.target.goal < e.target.rest;
  const improved = e.best !== null && e.previousBest !== null ? (lowerIsBetter ? e.best < e.previousBest : e.best > e.previousBest) : null;
  // Plan per side: one-side exercises prescribed "both" do every set on the left, then the right.
  const sides = def?.laterality === "unilateral" && e.target.side === "both" ? 2 : 1;
  const sideNote = sides === 2 ? (lang === "en" ? " (left and right)" : " (बायाँ और दायाँ)") : "";
  const doseDone =
    e.status === "skipped"
      ? null
      : e.target.reps !== null
        ? `${e.repsFull} / ${e.target.sets * e.target.reps * sides} ${lang === "en" ? "complete reps" : "पूरे हुए"}${sideNote}` +
          (e.repsPartial ? (lang === "en" ? ` · ${e.repsPartial} not complete` : ` · ${e.repsPartial} अधूरे`) : "") +
          // R3 (clarified 12 Dec 2026): why the others did not count, from the recorded facts only.
          (lang === "en" && e.mode === "camera" && (e.repsPartial || (e.capture?.uncertainAttempts ?? 0)) ? ` (${outcomeText(outcomeSummary(e.reps, e.target, e.capture?.uncertainAttempts ?? 0))})` : "")
        : `${e.holdsDone} / ${e.target.sets * sides} ${lang === "en" ? "holds" : "होल्ड"}${sideNote}`;
  const longest = e.holds.length ? Math.max(...e.holds.map((h) => h.seconds)) : null;
  // Problem reps grouped by problem ("Heels lifting: reps 1, 2, 5") instead of a long list.
  const groups = useMemo(() => {
    const g = new Map<string, { label: string; items: { i: number; n: number }[] }>();
    e.reps.forEach((r, i) => {
      for (const id of r.faults) {
        const label = def?.faults.find((f) => f.id === id)?.message[lang] ?? id;
        const x = g.get(id) ?? { label, items: [] };
        x.items.push({ i, n: i + 1 });
        g.set(id, x);
      }
    });
    e.holds.forEach((h, j) => {
      for (const id of h.faults) {
        const label = def?.faults.find((f) => f.id === id)?.message[lang] ?? id;
        const x = g.get(id) ?? { label, items: [] };
        x.items.push({ i: e.reps.length + j, n: j + 1 });
        g.set(id, x);
      }
    });
    // Reps that didn't count, grouped by why.
    e.reps.forEach((r, i) => {
      if (r.full) return;
      const why = shortReason(e.exercise.slug, r, lang);
      const id = `short-${why.key}`;
      const label = lang === "en" ? `Didn't count: ${why.key === "hold" ? "not held long enough at the end" : "not far enough"}` : `गिना नहीं गया: ${why.key === "hold" ? "आख़िर में काफ़ी देर नहीं रोका" : "पूरा नहीं पहुँचे"}`;
      const x = g.get(id) ?? { label, items: [] };
      x.items.push({ i, n: i + 1 });
      g.set(id, x);
    });
    return [...g.entries()];
  }, [e, def, lang]);

  return (
    <section className="flex flex-col gap-3 card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{e.exercise.name[lang]}</h3>
          {doseDone && (
            <p className="text-sm text-ink-soft">
              {doseDone}
              {e.mode === "manual" ? ` · ${T.manual[lang]}` : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {e.status !== "done" && <Badge tone="warn">{e.status === "skipped" ? T.skipped[lang] : T.stopped[lang]}</Badge>}
          {e.status === "done" && e.mode === "camera" && <Badge tone="good">{lang === "en" ? "Camera" : "कैमरा"}</Badge>}
          {e.feeling && (
            <Badge tone={e.feeling === "painful" ? "bad" : e.feeling === "hard" ? "warn" : "good"}>
              {T.feeling[lang]}: {feelingWord(e.feeling, lang)}
            </Badge>
          )}
        </div>
      </div>

      {e.mode === "camera" && (
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {e.target.reps !== null ? (
            <Def label={T.best[lang]}>
              {valueText(e.best, e.target.unit)}
              {e.previousBest !== null && (
                <span className={`ml-1 text-xs ${improved ? "text-good" : "text-ink-faint"}`}>
                  ({improved ? "▲" : "▼"} {T.last[lang]} {valueText(e.previousBest, e.target.unit)})
                </span>
              )}
            </Def>
          ) : (
            <Def label={T.longest[lang]}>
              {longest !== null ? `${longest} s` : "–"}
              {e.target.holdSeconds ? <span className="ml-1 text-xs text-ink-faint">/ {e.target.holdSeconds} s</span> : null}
            </Def>
          )}
          <Def label={T.score[lang]}>{e.quality ?? "–"}/100</Def>
          <Def label={T.problems[lang]}>{problems.length}</Def>
          <Def label={T.seen[lang]}>{e.visibleRatio !== null ? `${Math.round(e.visibleRatio * 100)}%` : "–"}</Def>
        </dl>
      )}
      {showCapture && <CaptureLine e={e} />}
      {viewer === "doctor" && <ExperimentalMeasurements e={e} />}
      {e.faults.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {e.faults.map((f) => (
            <li key={f.id}>
              <Badge tone={f.severity === "major" ? "bad" : "warn"}>
                ⚠ {f.message[lang]} ×{f.count}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      {detail}
      {viewer === "doctor" && track && (
        <>
          {!detail && <FigurePlayer track={track} marks={marks} autoPlay={false} title={lang === "en" ? "Movement replay (joint positions only, no video)" : "गति का रीप्ले"} />}
          {e.reps.length > 0 && (
            <RepChart
              reps={e.reps.map((r, i) => ({
                label: `Rep ${i + 1}${r.side ? ` (${r.side})` : ""}, set ${r.set}`,
                value: r.peak,
                tone: r.faults.length ? "problem" : r.full ? "good" : "partial",
                note: r.faults.length ? `${faultText(e.exercise.slug, r.faults, "en")} · ${repNote(r, e.target)}` : repNote(r, e.target),
              }))}
              goal={e.target.goal}
              unit={e.target.unit}
              lowerIsBetter={lowerIsBetter}
              onPick={(i) => setOpen(i)}
            />
          )}
          {/* Prescription integrity R11: the recorded target, its source and the engine that used it. */}
          <p className="text-xs text-ink-soft" data-target-source={e.target.source ?? "unknown"}>{targetSourceText(e.target)}</p>
          {open !== null && marks[open] && (
            <div className="rounded-2xl border border-line p-3">
              <FigurePlayer track={track} marks={marks} startMs={Math.max(0, marks[open].startMs - 500)} endMs={marks[open].endMs + 500} compact title={marks[open].label} />
            </div>
          )}
        </>
      )}
      {viewer === "doctor" && e.mode === "camera" && !e.hasTrack && <p className="text-sm text-ink-faint">No movement track was saved for this exercise.</p>}

      {viewer === "patient" && groups.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">{lang === "en" ? "Reps to improve" : "जिन्हें सुधारना है"}</p>
          <ul className="flex flex-col gap-2">
            {groups.map(([id, g]) => {
              const holdS = (def?.reps?.holdMs ?? 0) / 1000;
              const cue =
                id === "short-hold"
                  ? lang === "en" ? `Hold the end position for ${holdS} seconds before coming back.` : `वापस आने से पहले आख़िरी स्थिति ${holdS} सेकंड रोकिए।`
                  : id === "short-range"
                    ? lang === "en" ? "Move only as far as is comfortable. Your physio will review your range." : "जितना आराम से हो सके, उतना ही कीजिए। आपके फ़िज़ियो आपकी रेंज देखेंगे।"
                    : def?.faults.find((f) => f.id === id)?.cue[lang];
              return (
                <li key={id} className="rounded-2xl border border-line p-3">
                  <p className="text-sm font-semibold">⚠ {g.label}</p>
                  {cue && <p className="text-sm text-ink-soft">{lang === "en" ? "Next time: " : "अगली बार: "}{cue}</p>}
                  {track && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-ink-soft">{e.target.reps !== null ? (lang === "en" ? "See rep" : "देखिए") : lang === "en" ? "See hold" : "होल्ड देखिए"}</span>
                      {g.items.map(({ i, n }) => (
                        <button
                          key={i}
                          type="button"
                          aria-pressed={open === i}
                          onClick={() => setOpen(open === i ? null : i)}
                          className={`min-w-9 rounded-lg border px-2 py-1 text-sm font-semibold ${open === i ? "border-accent-500 bg-accent-50 text-accent-700 font-semibold" : "border-line bg-white"}`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  {open !== null && g.items.some((x) => x.i === open) && track && marks[open] && (
                    <div className="mt-2">
                      <FigurePlayer track={track} marks={marks} startMs={Math.max(0, marks[open].startMs - 500)} endMs={marks[open].endMs + 500} compact title={marks[open].label} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {(e.feedbackTags.length > 0 || e.feedbackNote) && (
        <div className="rounded-2xl bg-brand-50 p-3 text-sm">
          <p className="font-semibold">{viewer === "doctor" ? T.feedback[lang] : T.myFeedback[lang]}</p>
          {e.feedbackTags.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {e.feedbackTags.map((t) => (
                <li key={t}>
                  <Badge tone={t === "hurt" ? "bad" : t === "not-counted" || t === "not-seen" || t === "unclear" ? "warn" : "brand"}>{FEEDBACK_WORDS[t]?.[lang] ?? t}</Badge>
                </li>
              ))}
            </ul>
          )}
          {e.feedbackNote && <p className="mt-1">"{e.feedbackNote}"</p>}
        </div>
      )}

      {viewer === "patient" && e.videoOnPhone && (
        <div className="flex flex-col gap-2">
          <Button tone="plain" onClick={() => setShowVideo((v) => !v)}>
            {showVideo ? T.hide[lang] : T.video[lang]}
          </Button>
          {showVideo && <PhoneVideo id={e.id} lang={lang} e={e} />}
        </div>
      )}
    </section>
  );
}

function Def({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-canvas p-2">
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

/** Plays the exercise video kept on this phone, with the body outline drawn on top. */
function PhoneVideo({ id, lang, e }: { id: string; lang: Lang; e?: ReportExercise }) {
  const [v, setV] = useState<StoredVideo | null | undefined>(undefined);
  // Approved recap (24 Dec 2026): the saved form faults on this video's clock; red joints and the correction at that moment.
  const def = e ? findExercise(e.exercise.slug) : undefined;
  const rule = (id: string) => def?.faults.find((f) => f.id === id);
  const formEvents = (e as { formEvents?: Parameters<typeof momentsOf>[0] } | undefined)?.formEvents;
  const moments = useMemo(() => (v && e ? momentsOf(formEvents, e.reps, v.trackOffsetMs) : []), [v, e, formEvents]);
  const momentsRef = useRef<Moment[]>([]);
  momentsRef.current = moments;
  const [shown, setShown] = useState<Moment | null>(null);
  const shownRef = useRef<Moment | null>(null);
  const durations = useRef<(number | null)[]>([]);
  const pendingTime = useRef<number | null>(null);
  // V2: one object URL per segment (one unless the camera was restarted during the exercise); `seg` is the one shown.
  const [urls, setUrls] = useState<string[]>([]);
  const [seg, setSeg] = useState(0);
  const autoplayNext = useRef(false);
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const url = urls[seg] ?? null;
  const starts = useRef<number[]>([]);

  useEffect(() => {
    let made: string[] = [];
    void getVideo(id).then((found) => {
      setV(found);
      if (found) {
        const parts = playbackSegments(found);
        starts.current = parts.map((p) => p.startMs);
        made = parts.map((p) => URL.createObjectURL(p.blob));
        setUrls(made);
        setSeg(0);
      }
    });
    return () => {
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [id]);

  // V2: when a segment ends during playback, the next one starts by itself.
  useEffect(() => {
    if (!autoplayNext.current) return;
    autoplayNext.current = false;
    void video.current?.play();
  }, [seg]);

  // Draw the outline for the current playback time.
  useEffect(() => {
    if (!v || !url) return;
    let raf = 0;
    const draw = () => {
      const el = video.current;
      const c = canvas.current;
      if (el && c) {
        const w = c.clientWidth;
        const h = c.clientHeight;
        c.width = w;
        c.height = h;
        const g = c.getContext("2d")!;
        g.clearRect(0, 0, w, h);
        const ms = (starts.current[seg] ?? 0) + el.currentTime * 1000;
        const sample = outlineAt(v.outline, ms);
        const now = momentAt(momentsRef.current, ms);
        if (now !== shownRef.current) { shownRef.current = now; setShown(now); }
        const red = new Set(now?.joints ?? []);
        if (sample && el.videoWidth) {
          // Fit like object-contain.
          const k = Math.min(w / el.videoWidth, h / el.videoHeight);
          const vw = el.videoWidth * k;
          const vh = el.videoHeight * k;
          const ox = (w - vw) / 2;
          const oy = (h - vh) / 2;
          const pt = (j: number) => ({ x: ox + sample![1 + j * 2]! * vw, y: oy + sample![2 + j * 2]! * vh });
          g.strokeStyle = "rgba(255,255,255,0.9)";
          g.lineWidth = 3;
          g.lineCap = "round";
          for (const [a, b] of SKELETON) {
            if (sample.length <= 2 + Math.max(a, b) * 2) continue;
            const A = pt(a);
            const B = pt(b);
            g.strokeStyle = red.has(a) && red.has(b) ? "#ff5757" : "rgba(255,255,255,0.9)";
            g.lineWidth = red.has(a) && red.has(b) ? 5 : 3;
            g.beginPath();
            g.moveTo(A.x, A.y);
            g.lineTo(B.x, B.y);
            g.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [v, url, seg]);

  if (v === undefined) return <p className="text-sm text-ink-faint">…</p>;
  if (!v || !url) return <p className="text-sm text-ink-soft">{T.noVideo[lang]}</p>;
  return (
    <div className="flex flex-col gap-1">
      <div className="relative overflow-hidden rounded-2xl bg-black">
        <video
          ref={video}
          src={url}
          playsInline
          onLoadedMetadata={(ev) => {
            const el = ev.currentTarget;
            durations.current[seg] = Number.isFinite(el.duration) ? el.duration * 1000 : null;
            if (pendingTime.current !== null) { el.currentTime = pendingTime.current; pendingTime.current = null; void el.play(); }
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            if (seg + 1 < urls.length) {
              autoplayNext.current = true;
              setSeg(seg + 1);
            } else setPlaying(false);
          }}
          className={`aspect-[3/4] w-full object-contain sm:aspect-video ${v.mirrored ? "-scale-x-100" : ""}`}
        />
        <canvas ref={canvas} className={`pointer-events-none absolute inset-0 size-full ${v.mirrored ? "-scale-x-100" : ""}`} aria-hidden />
        {shown && (
          <p role="status" className="absolute inset-x-3 bottom-3 mx-auto w-fit max-w-[90%] truncate rounded-full bg-[#b42323]/95 px-3 py-1 text-center text-xs font-semibold text-white" data-testid="recap-correction">
            {shown.rep !== null ? (lang === "en" ? `Rep ${shown.rep} · ` : `बार ${shown.rep} · `) : ""}{rule(shown.fault)?.cue[lang] ?? rule(shown.fault)?.message[lang] ?? shown.fault}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          tone="plain"
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => {
            const el = video.current;
            if (!el) return;
            if (el.paused) void el.play();
            else el.pause();
          }}
        >
          {playing ? "❚❚" : "▶"}
        </Button>
        <Button
          tone="plain"
          onClick={() => {
            if (seg !== 0) {
              autoplayNext.current = false;
              setSeg(0);
            } else if (video.current) video.current.currentTime = 0;
          }}
        >
          ⟲
        </Button>
      </div>
      {moments.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="moments-to-improve">
          <p className="text-sm font-semibold">{lang === "en" ? "Moments to improve" : "सुधारने वाले पल"}</p>
          <ul className="flex flex-col gap-1">
            {moments.map((m, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={shown === m}
                  className={`w-full rounded-lg border px-2 py-1.5 text-left text-sm ${shown === m ? "border-[#b42323] bg-red-50 text-[#791f1f]" : "border-line bg-white"}`}
                  onClick={() => {
                    const target = seekFor(starts.current, urls.map((_, k) => durations.current[k] ?? null), m.atMs);
                    if (!target) return;
                    if (target.seg !== seg) { pendingTime.current = target.time; autoplayNext.current = false; setSeg(target.seg); }
                    else if (video.current) { video.current.currentTime = target.time; void video.current.play(); }
                  }}
                >
                  <span className="font-semibold tabular-nums">{clock(m.atMs)}</span>
                  {m.rep !== null ? (lang === "en" ? ` · Rep ${m.rep}` : ` · बार ${m.rep}`) : ""}
                  {m.side ? (lang === "en" ? ` · ${m.side}` : ` · ${m.side === "left" ? "बायाँ" : "दायाँ"}`) : ""}
                  {" · "}{rule(m.fault)?.message[lang] ?? m.fault}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Test accounts only (Phase 1.8): how this result was captured. Results saved before 6 Dec 2026 have no record. */
function CaptureLine({ e }: { e: ReportExercise }) {
  const c = e.capture;
  const text = !c
    ? "Capture details: not recorded (saved before engine logging)"
    : [
        `Engine: ${c.engine === null ? "none (manual)" : c.engine === "experimental" ? "Experimental" : "Original"}${c.engineVersion ? ` (${c.engineVersion})` : ""}`,
        `Mode: ${e.mode}`,
        c.trackingLosses !== null ? `Out of view: ${c.trackingLosses}× (${c.lostSeconds ?? 0} s)` : null,
        c.cameraFallback ? `Camera failed: ${c.cameraFallback}` : null,
        // 26 Dec 2026: each movement the camera could not confirm (never counted), with when and why.
        c.unconfirmed?.length ? `Not confirmed by the camera: ${unconfirmedLines(c.unconfirmed).join("; ")}` : null,
        c.small?.length ? `Movements too small or too quick to be an attempt: ${unconfirmedLines(c.small).join("; ")}` : null,
        // Counted by tapping after a mid-exercise camera failure: in the totals, never among the measured reps.
        c.manualReps || c.manualHolds ? `Tapped after camera failed: ${c.manualReps ?? 0} rep${c.manualReps === 1 ? "" : "s"}${c.manualHolds ? `, ${c.manualHolds} hold${c.manualHolds === 1 ? "" : "s"}` : ""}` : null,
        `Build: ${c.appBuild}`,
      ]
        .filter(Boolean)
        .join(" · ");
  return (
    <p className="break-words rounded-xl border border-dashed border-field px-3 py-2 text-[11px] text-ink-soft" data-capture={c?.engine ?? "none"}>
      {text}
    </p>
  );
}

/**
 * Phase 3 (IN3): the experimental engine's per-rep measurements, for the clinician only, collapsed and labelled as not
 * clinically validated. Shown only when the session saved them (experimental engine, from 7 Dec 2026). Plain values:
 * no finding, score or judgement is derived from them.
 */
function ExperimentalMeasurements({ e }: { e: ReportExercise }) {
  const reps = e.reps.filter((r) => r.analysis);
  if (!reps.length) return null;
  const unit = e.target.unit === "deg" ? "°" : e.target.unit ? ` ${e.target.unit}` : "";
  const s = (ms: number) => (ms / 1000).toFixed(1);
  const NA = "not assessed";
  const why = (x?: string) => (x && x !== "ok" ? `${NA} (${x.replace(/-/g, " ")})` : NA);
  const ruleName = (id: string) => getExercise(e.exercise.slug)?.faults.find((f) => f.id === id)?.message.en ?? id;
  // Phase 4 BM6: rep-to-rep variation per side, over reps whose range / timing were assessed (needs 3 or more).
  const cons = consistencyOf(reps.map((r) => ({ side: r.side, excursion: r.analysis!.rom.excursion, durationMs: r.analysis!.durationMs ?? null })));
  const pct = (x: number | null) => (x === null ? NA : `${Math.round(x * 1000) / 10}%`);
  const consRows = (["both", "left", "right"] as const).filter((k) => cons[k].n > 0);
  return (
    <details className="rounded-xl border border-dashed border-field px-3 py-2 text-xs text-ink-soft" data-experimental-measurements>
      <summary className="cursor-pointer font-semibold">Experimental measurements, not clinically validated</summary>
      <p className="mt-1">
        Engineering values from the camera for development and review. They are not clinical findings and have not been checked
        against a reference measurement. Ranges are changes in the person's own joint angle, not absolute angles, measured three
        ways: from the rest position just before the rep, within the movement itself, and from the first still moment of the
        session. Values from different camera angles are not comparable. "Not assessed" means the camera did not allow a
        reliable value; "-" means the session was saved before that measurement existed.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left tabular-nums">
          <thead>
            <tr>
              <th className="pr-2">Rep</th>
              <th className="pr-2">Side</th>
              <th className="pr-2">Counted</th>
              <th className="pr-2">Range reached</th>
              <th className="pr-2" title="From the rest position held just before this rep">From rest before rep</th>
              <th className="pr-2" title="From where this movement started to its peak (also for continuous reps)">This movement</th>
              <th className="pr-2" title="From the first still moment at rest in this session">From session start posture</th>
              <th className="pr-2">Out / top / back (s)</th>
              <th className="pr-2">Speed out / back</th>
              <th className="pr-2">Camera view</th>
              <th className="pr-2">Form checks</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {reps.map((r, i) => {
              const a = r.analysis!;
              const as = a.assessed;
              const checks = Object.entries(a.formChecks ?? {});
              const seen = checks.filter(([, v]) => v === "fault").map(([id]) => ruleName(id));
              const notJudged = checks.length
                ? checks.filter(([, v]) => v === "not-assessed").map(([id]) => ruleName(id))
                : a.formUnassessed.map(ruleName);
              const notes = [
                a.sideCheck?.ambiguous ? "both sides moved about equally (side not identified)" : "",
                a.sideCheck?.sameAsPrevious ? "same side as the previous rep" : "",
                a.sideCheck?.mismatch ? `the ${a.sideCheck.moved} side moved more` : "",
                a.symmetry
                  ? a.symmetry.within
                    ? "left and right within measurement uncertainty"
                    : `left ${a.symmetry.left}${unit}, right ${a.symmetry.right}${unit} (difference above measurement uncertainty; unverified)`
                  : "",
              ].filter(Boolean);
              const speed = a.speed
                ? a.speed.out === null || a.speed.return === null
                  ? why(as?.speed)
                  : `${a.speed.out} / ${a.speed.return}${unit}/s`
                : "-";
              return (
                <tr key={i} className="border-t border-field/60 align-top">
                  <td className="pr-2">{i + 1}</td>
                  <td className="pr-2">{r.side ?? "both"}</td>
                  <td className="pr-2">{a.counted ? "yes" : "no"}</td>
                  <td className="pr-2">{Math.round(a.depth * 100)}% of target</td>
                  <td className="pr-2">{a.rom.excursion === null ? (as ? why(as.range) : "-") : `${a.rom.excursion}${unit}`}</td>
                  <td className="pr-2">{a.cycle ? (a.cycle.excursion === null ? why(a.cycle.assessed) : `${a.cycle.excursion}${unit}`) : "-"}</td>
                  <td className="pr-2">{a.session ? (a.session.excursion === null ? why(a.session.assessed) : `${a.session.excursion}${unit}`) : "-"}</td>
                  <td className="pr-2">
                    {a.phases ? `${s(a.phases.outMs)} / ${s(a.phases.peakMs)} / ${s(a.phases.returnMs)}` : why(as?.timing)}
                  </td>
                  <td className="pr-2">{speed}</td>
                  <td className="pr-2">
                    {a.confidence.level === "ok" ? "clear" : "unclear"}
                    {typeof a.turnDeg === "number" ? `, turned ${a.turnDeg}°` : ""}
                  </td>
                  <td className="pr-2">
                    {[seen.length ? `seen: ${seen.join(", ")}` : checks.length ? "none seen" : "", notJudged.length ? `${NA}: ${notJudged.join(", ")}` : ""]
                      .filter(Boolean)
                      .join("; ")}
                  </td>
                  <td>{notes.join("; ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {consRows.length > 0 && (
        <p className="mt-2" data-experimental-consistency>
          Rep-to-rep variation (coefficient of variation; range from rest before each rep):{" "}
          {consRows
            .map((k) => `${k === "both" ? "" : `${k}: `}range ${pct(cons[k].excursionCv)}, duration ${pct(cons[k].durationCv)}`)
            .join("; ")}
          . Needs three or more reps with an assessed value.
        </p>
      )}
    </details>
  );
}
