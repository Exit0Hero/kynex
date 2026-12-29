import { getGetSessionQueryKey, reviewSession, useGetSession, type Me } from "@kynex/api-client-react";
import { useState } from "react";
import { LangSwitch } from "../../components/LangSwitch.tsx";
import { SuggestedCards } from "../../components/shop/SuggestedCard.tsx";
import { SuggestProduct } from "../../components/shop/SuggestProduct.tsx";
import { SessionReportView } from "../../components/SessionReport.tsx";
import { Card, Shell } from "../../components/Shell.tsx";
import { Button, ErrorText, inputCls, Loading } from "../../components/ui.tsx";
import { failed, must, ok, useAction } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { readSessionTimeline } from "../../lib/session-timeline.ts";
import { downloadSessionPdf } from "../../lib/session-pdf.ts";

/** One session: the patient's report, or the doctor's detailed analysis with the review. */
export function SessionPage({ me, sessionId }: { me: Me; sessionId: string }) {
  const q = useGetSession(sessionId, { query: { queryKey: getGetSessionQueryKey(sessionId) } });
  const report = ok(q);
  const [lang] = useLang();
  const [pdfError, setPdfError] = useState<string | null>(null);
  const staff = me.role !== "patient";
  const back = staff ? { href: report ? `/patients/${report.patient.id}` : "/", label: report?.patient.displayName ?? "Back" } : { href: "/reports", label: lang === "en" ? "My reports" : "मेरी रिपोर्ट" };
  return (
    <Shell
      me={me}
      title={staff ? `Session analysis${report ? `: ${report.patient.displayName}` : ""}` : lang === "en" ? "Session report" : "सेशन रिपोर्ट"}
      back={back}
      wide={staff}
      aside={staff ? undefined : <LangSwitch />}
    >
      {!report ? (
        failed(q) ? <p className="text-bad">{failed(q)}</p> : <Loading />
      ) : (
        <>
          {staff && <ReviewBox sessionId={sessionId} reviewed={!!report.review} note={report.review?.note ?? ""} status={report.status} patientId={report.patient.id} />}
          {!staff && report.status !== "in-progress" && report.endedAt && (
            <div className="rounded-2xl bg-white p-4 shadow-soft">
              <Button onClick={() => {
                setPdfError(null);
                try { downloadSessionPdf(report, me.testAccount ? readSessionTimeline(sessionId) : null); }
                catch { setPdfError(lang === "en" ? "Could not create the PDF. Please try again." : "PDF नहीं बना सकी। फिर से कोशिश करें।"); }
              }}>
                {lang === "en" ? "Download session PDF" : "सेशन PDF डाउनलोड करें"}
              </Button>
              <p className="mt-2 text-xs text-ink-soft">{lang === "en" ? "English PDF: exercise totals, recorded reps and holds, camera observations, and the full-session timeline when available on this device. Keep this private." : "अंग्रेज़ी PDF: व्यायाम, रिकॉर्ड की गई गिनती और होल्ड, कैमरा अवलोकन और इस डिवाइस पर उपलब्ध सेशन टाइमलाइन। इसे निजी रखें।"}</p>
              <ErrorText>{pdfError}</ErrorText>
            </div>
          )}
          <div className="sh-rep">
            <div>
              <SessionReportView report={report} lang={staff ? "en" : lang} viewer={staff ? "doctor" : "patient"} showCapture={me.testAccount} />
            </div>
            {!staff && <SuggestedCards sessionId={sessionId} lang={lang} />}
          </div>
        </>
      )}
    </Shell>
  );
}

function ReviewBox({ sessionId, reviewed, note: initial, status, patientId }: { sessionId: string; reviewed: boolean; note: string; status: string; patientId: string }) {
  const act = useAction();
  const [note, setNote] = useState(initial);
  if (status === "in-progress") return null;
  return (
    <Card title={reviewed ? "Reviewed" : "Review this session"}>
      <div className="mt-2 flex flex-col gap-2">
        <textarea
          className={inputCls}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          placeholder="Optional note for the patient (they see it on their report)"
        />
        <ErrorText>{act.error}</ErrorText>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button disabled={act.busy} onClick={() => act.run(() => must(reviewSession(sessionId, { note })))}>
            {reviewed ? "Update the review" : "Mark as reviewed"}
          </Button>
          <SuggestProduct patientId={patientId} sessionId={sessionId} />
        </div>
      </div>
    </Card>
  );
}
