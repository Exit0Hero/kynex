import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { chooseJourney, fetchCentres, JOURNEY_KEY, searchCentres, type Centre, type CentreSearch, type FoundNear, type NearCentre, type PlaceShown, type RegionId } from "../../lib/centres/api.ts";
import { alsoAround, askVisit, goodNews, kmOf, L, listTitle, nameOf, noneIn, problemOf, readReply, seeAll, shortPlace, spokenList, spokenNone, spokenRight, visitTitle, type Lang } from "../../lib/centres/words.ts";
import { signupVoice, tellVoice, type SignupHeard } from "../../lib/signup/voice.ts";
import { useTapPause } from "../../lib/use-tap-pause.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { useAssistant } from "../next/Assistant.tsx";
import { KynexAI } from "../next/KynexAI.tsx";
import { NIco } from "../next/NIco.tsx";
import { KynexLine } from "../signup/parts.tsx";
import { Message, Page12, Row12 } from "../signup12/parts.tsx";
import { CentreVisit } from "./CentreVisit.tsx";

type Page =
  | { is: "where" }
  /** Matched by its sound only: read back before it is used. */
  | { is: "right"; said: string; r: Exclude<CentreSearch, { found: "ask" }> }
  /** The same name in several places. */
  | { is: "which"; options: { label: string; pin: string }[] }
  /** Only the city is known: the area or PIN code finds the nearest. */
  | { is: "area"; r: FoundNear }
  | { is: "list" }
  | { is: "none"; place: PlaceShown }
  | { is: "all" };

const CITIES: { id: RegionId; en: string; hi: string }[] = [
  { id: "mumbai", en: "Mumbai", hi: "मुंबई" },
  { id: "delhi", en: "Delhi NCR", hi: "दिल्ली NCR" },
  { id: "bengaluru", en: "Bengaluru", hi: "बेंगलुरु" },
  { id: "pune", en: "Pune", hi: "पुणे" },
  { id: "hyderabad", en: "Hyderabad", hi: "हैदराबाद" },
];

/**
 * "WHERE DO YOU LIVE?" (drawings approved 26 Dec 2026). In sign-up after the basic details, not counted. It
 * decides the patient's journey: near a QI Spine centre they can choose to visit one; anywhere else, or if they
 * prefer, everything is done at home with the app.
 *
 * In sign-up (`signup`) it comes before the talk or tap choice, so it is by tapping only and nothing speaks or listens
 * (approved 28 Dec 2026). On its own page, by touch or by talking, it is the same step: a city, an area or a PIN code. "Check another location" looks at one more
 * place and never asks why; where they live stays what they said first. Nothing here is guessed: a name matched only
 * by its sound is read back, a name in several places is asked about, and "closest" is said only when it is known.
 * "I'd like to visit" opens that centre's booking calendar; the step ends once the visit is booked.
 */
export function LocationStep({ lang, way, head, foot, signup = false, onDone }: { signup?: boolean; lang: Lang; way: "talk" | "tap"; head: (onBack?: () => void) => ReactNode; foot: (main?: ReactNode) => ReactNode; onDone: (chosen: Centre | null) => Promise<void> }) {
  const en = lang === "en";
  const ai = useAssistant();
  const [page, setPage] = useState<Page>({ is: "where" });
  /** Where they live, as they first said it. Another location never changes it. */
  const [home, setHome] = useState<PlaceShown | null>(null);
  /** The searches with centres near them: home first, then the other location looked at. */
  const [seen, setSeen] = useState<FoundNear[]>([]);
  const [shown, setShown] = useState(0);
  const [region, setRegion] = useState<RegionId>("mumbai");
  const [text, setText] = useState("");
  const [open, setOpen] = useState<Centre | NearCentre | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  /** The last words said, shown under "You said". */
  const [said, setSaid] = useState<string | null>(null);
  /** On the list, Kynex asks about another location first, then whether they would like to visit. */
  const asked = useRef<"other" | "visit">("other");
  const all = useQuery({ queryKey: ["centres"], queryFn: fetchCentres, enabled: page.is === "all", staleTime: Infinity });
  const list = seen[shown];
  const qc = useQueryClient();
  /** The centre they would like to visit: its calendar is on the screen. */
  const [booking, setBooking] = useState<Centre | null>(null);
  useTapPause(`place:${page.is}:${shown}`);

  const go = (to: Page) => {
    setMessage(undefined);
    setText("");
    setOpen(null);
    setAdding(false);
    asked.current = "other";
    window.scrollTo({ top: 0 });
    setPage(to);
  };
  /** Uses a place that is known. Returns the page it leads to. */
  const use = (r: Exclude<CentreSearch, { found: "ask" }>, other: boolean): Page => {
    if (!other) setHome(r.place);
    let to: Page;
    if (r.found === "none") {
      if (!other) setSeen([]);
      to = { is: "none", place: r.place };
    } else if (r.place.cityOnly && r.centres.length > 1 && !other) {
      setSeen([r]);
      setShown(0);
      to = { is: "area", r };
    } else {
      setSeen(other && seen[0] ? [seen[0], r] : [r]);
      setShown(other && seen[0] ? 1 : 0);
      to = { is: "list" };
    }
    go(to);
    return to;
  };
  /** What Kynex asks aloud on a page. */
  const ask = (p: Page, l: FoundNear | undefined): string => {
    if (p.is === "right") return spokenRight(p.r.place, lang);
    if (p.is === "which") return `${L.which[lang]} ${p.options.map((o) => o.label).join("; ")}`;
    if (p.is === "area") return `${goodNews(p.r, lang)} ${L.visitOne[lang]}`;
    if (p.is === "list" && l) return spokenList(l, lang);
    if (p.is === "none") return spokenNone(p.place, lang);
    if (p.is === "all") return askVisit(null, lang);
    return L.whereAloud[lang];
  };

  /** Looks a place up and moves on. Null: it could not be used, and the message says why. */
  async function look(place: string, other: boolean, heard?: string): Promise<{ to: Page; r: CentreSearch } | null> {
    const words = place.trim();
    if (!words || busy) return null;
    setBusy(true);
    setMessage(undefined);
    try {
      const r = await searchCentres(words);
      if (r.found === "ask") {
        if (r.why === "several-places") {
          // Kept in the pop-up's own list when another location is being looked at.
          const to: Page = { is: "which", options: r.options };
          if (other) setOtherOptions(r.options);
          else go(to);
          return { to, r };
        }
        setMessage(problemOf(r, lang));
        return null;
      }
      if (other && r.found === "none") {
        setMessage(noneIn(r.place, lang));
        return { to: page, r };
      }
      if (heard && !r.place.sure && !other) {
        const to: Page = { is: "right", said: heard, r };
        go(to);
        return { to, r };
      }
      return { to: use(r, other), r };
    } catch (e) {
      setMessage((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  const [otherOptions, setOtherOptions] = useState<{ label: string; pin: string }[]>([]);

  async function choose(c: Centre | null) {
    if (busy) return false;
    setBusy(true);
    setMessage(undefined);
    try {
      qc.setQueryData(JOURNEY_KEY, await chooseJourney(c ? { way: "centre", centreId: c.id } : { way: "app" }, home));
      setOpen(null);
      window.scrollTo({ top: 0 });
      if (c) setBooking(c);
      else await onDone(null);
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ---- By talking -------------------------------------------------------------------------------------------------
  const byVoice = useRef(false);
  async function heard(words: string, exact?: string): Promise<SignupHeard> {
    const next = (next_question: string | null, note = "", ok = true): SignupHeard => ({ ok, understood: ok ? ["where they live"] : [], not_sure: null, next_question, note });
    const failed = () => next(null, "That could not be saved. Ask the patient to press the button on the screen.", false);
    const moved = (q: string | null) => {
      byVoice.current = true;
      return next(q);
    };
    const shownAs = exact && exact.trim().length >= words.length * 0.6 ? exact.trim() : words;
    setSaid(shownAs);
    const near = list?.centres ?? [];
    const onScreen: Centre[] = page.is === "all" ? (all.data?.regions.flatMap((r) => r.centres) ?? []) : near;
    const reply = readReply(words, page.is === "list" || page.is === "all" || open ? onScreen : []);
    const done = "The choice is saved. Say only a few words, such as all right: a [screen] message gives you what comes next.";
    const pick = async (c: Centre | null) => ((await choose(c)) ? next(null, done) : failed());

    if (page.is === "right") {
      if (reply.is === "yes") {
        const to = use(page.r, false);
        return moved(ask(to, page.r.found === "near" ? page.r : undefined));
      }
      if (reply.is === "no") {
        go({ is: "where" });
        return moved(L.whereAloud[lang]);
      }
    } else if (page.is !== "where" && page.is !== "which") {
      if (reply.is === "app") return pick(null);
      if (page.is === "none" && reply.is === "yes") return pick(null);
      if (page.is === "none" && reply.is === "no") return next(null, "Tell the patient they can press See our centres in other cities, or name another place.");
      if (reply.is === "centre") {
        setOpen(reply.centre);
        asked.current = "visit";
        return next(askVisit(reply.centre, lang));
      }
      const focus = open ?? (near[0]?.closest || near.length === 1 ? near[0]! : null);
      if (reply.is === "visit" || (reply.is === "yes" && asked.current === "visit")) {
        // They asked for the visit themselves and it is clear which centre: its calendar opens, with no second question.
        const clear = reply.is === "visit" && (!!open || page.is === "list");
        if (page.is !== "area" && focus && (asked.current === "visit" || clear)) return pick(focus);
        asked.current = "visit";
        if (page.is === "area") return next(L.visitOne[lang]);
        if (focus) setOpen(focus);
        return next(askVisit(focus, lang));
      }
      if (reply.is === "yes") return next(page.is === "area" ? L.area[lang] : en ? "Which location would you like to check?" : "कौन सी जगह देखनी है?");
      if (reply.is === "no") {
        if (page.is === "area") {
          go({ is: "list" });
          return moved(askVisit(null, lang));
        }
        if (open && asked.current === "visit") setOpen(null);
        const again = asked.current === "visit";
        asked.current = "visit";
        return next(askVisit(again ? null : focus, lang));
      }
    }
    // Anything else is a place.
    const other = page.is === "list" || page.is === "all";
    const got = await look(words, other && !!home, shownAs);
    if (!got) return next(null, "The place was not found. Tell the patient so in one short sentence, and ask for the area or the 6 digit PIN code. Never guess a place.", false);
    if (got.r.found === "none" && other && home) return next(`${noneIn(got.r.place, lang)} ${askVisit(null, lang)}`);
    if (got.r.found === "ask" && other && home) {
      setAdding(true);
      return next(ask(got.to, undefined));
    }
    return moved(ask(got.to, got.r.found === "near" ? got.r : undefined));
  }
  const heardRef = useRef(heard);
  heardRef.current = heard;
  const question = page.is === "list" && asked.current === "visit" ? askVisit(open, lang) : ask(page, list);
  useEffect(() => {
    if (signup || booking) return; // Sign-up is by tapping here; the calendar listens for itself.
    signupVoice.current = {
      said: (t, exact) => heardRef.current(t, exact),
      now: () => ({ moment: "Where you live", question, answered: [], still_to_ask: [], safety: false, kind: way }),
    };
    // On this computer only, so the talk way can be walked through by a script exactly as the voice drives it.
    if (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) (window as unknown as { __kynexSignupVoice?: typeof signupVoice }).__kynexSignupVoice = signupVoice;
  });
  useEffect(
    () => () => {
      signupVoice.current = null;
    },
    [],
  );
  // When the page moves by touch, or the microphone comes on, Kynex is told what to ask.
  const voiceOn = ai.state === "listening" || ai.state === "waiting" || ai.state === "speaking" || ai.state === "connecting";
  const told = useRef<string | null>(null);
  const key = `${page.is}:${shown}:${list?.place.label ?? ""}`;
  useEffect(() => {
    if (signup) return;
    if (booking) return void (told.current = null);
    if (!voiceOn || told.current === key) return;
    told.current = key;
    const own = byVoice.current;
    byVoice.current = false;
    if (!own && way === "talk") tellVoice(ai, `[screen] The page about where the patient lives is on the screen. Ask this, once, then wait: "${ask(page, list)}"`);
  }, [key, voiceOn, way, booking]); // eslint-disable-line react-hooks/exhaustive-deps

  if (booking) return <CentreVisit centre={booking} lang={lang} signup={signup} onBack={() => setBooking(null)} onDone={() => onDone(booking)} />;

  // ---- The pages --------------------------------------------------------------------------------------------------
  const submit = (other: boolean) => (e: FormEvent) => {
    e.preventDefault();
    setSaid(null);
    void look(text, other);
  };
  const field = (label: string) => (
    <label className={`nx-cfld ${message ? "bad" : ""}`}>
      <NIco name="pin" />
      <input value={text} onChange={(e) => (setText(e.target.value), setMessage(undefined))} placeholder={label} aria-label={label} aria-invalid={!!message} maxLength={80} autoComplete="off" enterKeyHint="search" />
    </label>
  );
  const problem = message && (
    <p role="alert" className="nx-cbad">
      {message}
    </p>
  );
  const appOnly = (
    <button type="button" className="nx-txtb" disabled={busy} onClick={() => void choose(null)}>
      {L.only[lang]}
    </button>
  );
  const youSaid = way === "talk" && said && (
    <div className="nx-g nx-heardc">
      <small>{L.youSaid[lang]}</small>“{said}”
    </div>
  );
  const row = (c: Centre | NearCentre) => {
    const km = "near" in c ? kmOf(c, lang) : null;
    return (
      <button key={c.id} type="button" className="nx-row nx-crow" onClick={() => setOpen(c)}>
        <span className="rl">
          <b>{nameOf(c, lang)}</b>
          <small>{c.address}</small>
        </span>
        {km && <span className="nx-ckm">{km}</span>}
        <NIco name="chev" />
      </button>
    );
  };
  const two = (c: Centre) => (
    <div className="nx-c2">
      <button type="button" className="nx-pb" disabled={busy} onClick={() => void choose(c)}>
        {L.visit[lang]}
      </button>
      <a className="nx-sb" href={c.mapsUrl} target="_blank" rel="noopener noreferrer">
        <NIco name="go" />
        {L.directions[lang]}
      </a>
    </div>
  );
  const closeX = (onClose: () => void) => (
    <button type="button" onClick={onClose} aria-label={L.close[lang]} className="absolute right-3.5 top-3.5 grid size-11 place-items-center rounded-full bg-[rgba(31,51,80,.06)]">
      <NIco name="close" />
    </button>
  );
  const sheets = (
    <>
      {open && (
        <Sheet onClose={() => setOpen(null)} label={visitTitle(open, lang)}>
          {closeX(() => setOpen(null))}
          <h3 className="pr-12">{visitTitle(open, lang)}</h3>
          <p className="nx-cad">{open.address}</p>
          {two(open)}
          {problem}
        </Sheet>
      )}
      {adding && (
        <Sheet onClose={() => (setAdding(false), setMessage(undefined))} label={L.another[lang]}>
          {closeX(() => (setAdding(false), setMessage(undefined)))}
          <h3 className="pr-12">{L.another[lang]}</h3>
          <form onSubmit={submit(true)}>
            {field(L.field[lang])}
            {problem}
            {otherOptions.length > 0 && (
              <div className="nx-cpills" role="group" aria-label={L.which[lang]}>
                {otherOptions.map((o) => (
                  <button key={o.pin} type="button" disabled={busy} onClick={() => void look(o.pin, true)}>
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            <button type="submit" className="nx-pb mt-4" disabled={!text.trim() || busy}>
              {L.next[lang]}
            </button>
          </form>
        </Sheet>
      )}
      {!signup && <KynexAI lang={lang} />}
    </>
  );

  if (page.is === "where") {
    return (
      <form className="contents" onSubmit={submit(false)}>
        <Page12
          top={head()}
          foot={foot(
            <button type="submit" className="nx-pb" disabled={!text.trim() || busy}>
              {L.next[lang]}
            </button>,
          )}
        >
          <KynexLine quiet={signup} topic={L.about[lang]} text={L.where[lang]} />
          {field(L.field[lang])}
          {problem}
          <div className="nx-cpills">
            {CITIES.map((c) => (
              <button key={c.id} type="button" disabled={busy} onClick={() => void look(c.en, false)}>
                {c[lang]}
              </button>
            ))}
          </div>
          {message ? (
            <button type="button" className="nx-txtb mt-2" onClick={() => go({ is: "all" })}>
              {L.showAll[lang]}
            </button>
          ) : (
            <p className="nx-sub mt-4">{(signup ? L.anotherCityTap : L.anotherCity)[lang]}</p>
          )}
          {sheets}
        </Page12>
      </form>
    );
  }

  if (page.is === "right") {
    const { r } = page;
    return (
      <Page12
        top={head(() => go({ is: "where" }))}
        foot={foot(
          <button type="button" className="nx-pb" disabled={busy} onClick={() => use(r, false)}>
            {L.yes[lang]}
          </button>,
        )}
      >
        <KynexLine quiet={signup} topic={L.about[lang]} text={L.right[lang]} />
        <div className="nx-g nx-heardc">
          <small>{L.youSaid[lang]}</small>“{page.said}”
        </div>
        <div className="nx-g nx-list mt-3">
          <div className="nx-row">
            <span className="nx-s12-chip">
              <NIco name="pin" />
            </span>
            <span className="rl">{r.place.label}</span>
            <button type="button" className="nx-ced" onClick={() => go({ is: "where" })}>
              {L.change[lang]}
            </button>
          </div>
        </div>
        {sheets}
      </Page12>
    );
  }

  if (page.is === "which") {
    return (
      <Page12 round top={head(() => go({ is: "where" }))} foot={foot()}>
        <KynexLine quiet={signup} topic={L.about[lang]} text={L.which[lang]} />
        <div className="rl-list mt-4">
          {page.options.map((o) => (
            <button key={o.pin} type="button" className="nx-s12-opt" disabled={busy} onClick={() => void look(o.pin, false)}>
              <span>{o.label}</span>
              <i className="rc" />
            </button>
          ))}
        </div>
        <Message>{message}</Message>
        {sheets}
      </Page12>
    );
  }

  if (page.is === "area") {
    const { r } = page;
    return (
      <form className="contents" onSubmit={submit(false)}>
        <Page12
          top={head(() => go({ is: "where" }))}
          foot={foot(
            <>
              <button type="submit" className="nx-pb" disabled={!text.trim() || busy}>
                {L.find[lang]}
              </button>
              {appOnly}
            </>,
          )}
        >
          <KynexLine quiet={signup} topic={L.about[lang]} text={goodNews(r, lang)} sub={L.visitOne[lang]} />
          {field(L.area[lang])}
          {problem}
          <button type="button" className="nx-txtb mt-1" onClick={() => go({ is: "list" })}>
            {seeAll(r, lang)}
          </button>
          {sheets}
        </Page12>
      </form>
    );
  }

  if (page.is === "none") {
    return (
      <Page12
        top={head(() => go({ is: "where" }))}
        foot={foot(
          <button type="button" className="nx-pb" disabled={busy} onClick={() => void choose(null)}>
            {L.carryOn[lang]}
          </button>,
        )}
      >
        <KynexLine quiet={signup} topic={L.about[lang]} text={noneIn(page.place, lang)} sub={L.noneSub[lang]} />
        {youSaid}
        <div className="nx-g nx-list mt-4">
          <Row12 icon="user" title={L.plan[lang]} />
          <Row12 icon="cam" title={L.camera[lang]} />
          <Row12 icon="chat" title={L.message[lang]} />
        </div>
        <button type="button" className="nx-txtb mt-1" onClick={() => go({ is: "all" })}>
          {L.otherCities[lang]}
        </button>
        <Message>{message}</Message>
        {sheets}
      </Page12>
    );
  }

  if (page.is === "all") {
    const here = all.data?.regions.find((r) => r.id === region);
    return (
      <div className="nx-cwide">
        <Page12
          top={head(() => go(home && !seen.length ? { is: "none", place: home } : { is: "where" }))}
          foot={foot(
            <button type="button" className="nx-pb" disabled={busy} onClick={() => void choose(null)}>
              {L.carryOn[lang]}
            </button>,
          )}
        >
          <h1 className="nx-ch">{L.ours[lang]}</h1>
          <div className="nx-cpills tight">
            {all.data?.regions.map((r) => (
              <button key={r.id} type="button" aria-pressed={r.id === region} onClick={() => setRegion(r.id)}>
                {en ? r.name : r.nameHi} <small>{r.centres.length}</small>
              </button>
            ))}
          </div>
          <p className="nx-sub mt-3 text-body">{L.tapOne[lang]}</p>
          {here && <div className="nx-g nx-list nx-crows mt-3">{here.centres.map(row)}</div>}
          <Message>{message ?? (all.isError ? (all.error as Error).message : undefined)}</Message>
          {sheets}
        </Page12>
      </div>
    );
  }

  // The centres, the closest first when that is known.
  if (!list) return null;
  const top = list.centres[0]!;
  const lead = top.closest || list.centres.length === 1;
  const rest = lead ? list.centres.slice(1) : list.centres;
  const km = kmOf(top, lang);
  return (
    <div className="nx-cwide">
      <Page12 top={head(() => go({ is: "where" }))} foot={foot(appOnly)}>
        <div className={lead && rest.length ? "nx-ccols" : undefined}>
          <div>
            {seen.length > 1 && (
              <div className="nx-cpills tight">
                {seen.map((s, i) => (
                  <button key={`${s.place.label}${i}`} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
                    {shortPlace(s.place)}
                  </button>
                ))}
              </div>
            )}
            <h1 className="nx-ch">{listTitle(list, shown === 0, lang)}</h1>
            {seen.length < 2 && (
              <p className="nx-cwhere">
                <NIco name="pin" />
                <span>{list.place.label}</span>
                <button type="button" className="nx-ced" onClick={() => go({ is: "where" })}>
                  {L.change[lang]}
                </button>
              </p>
            )}
            {lead && (
              <div className="nx-g nx-cbig">
                <div className="flex items-center justify-between gap-3">
                  <b>{nameOf(top, lang)}</b>
                  {km && <span className="nx-ckm">{km}</span>}
                </div>
                <p className="nx-cad">{top.address}</p>
                {two(top)}
              </div>
            )}
            <button type="button" className="nx-cadd" onClick={() => (setOtherOptions([]), setText(""), setMessage(undefined), setAdding(true))}>
              <NIco name="plus" />
              {L.another[lang]}
            </button>
            {!open && !adding && <Message>{message}</Message>}
          </div>
          {rest.length > 0 && (
            <div>
              {lead ? <p className="nx-clbl">{alsoAround(list, lang)}</p> : <p className="nx-sub mb-2 mt-4 text-body">{L.tapOne[lang]}</p>}
              <div className={`nx-g nx-list ${lead ? "" : "nx-crows"}`}>{rest.map(row)}</div>
            </div>
          )}
        </div>
        {list.centres.some((c) => c.near.by === "km") && <p className="nx-sub mt-3 text-note">{en ? "Distances use place data from GeoNames, CC BY 4.0." : "दूरी GeoNames के data से है, CC BY 4.0."}</p>}
        {sheets}
      </Page12>
    </div>
  );
}
