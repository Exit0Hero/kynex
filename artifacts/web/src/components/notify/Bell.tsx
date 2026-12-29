import { Link } from "wouter";
import { ok } from "../../lib/api.ts";
import { useLang } from "../../lib/lang.ts";
import { useNotificationList, useNotifySettings } from "../../lib/notify.ts";
import { NIco } from "../next/NIco.tsx";

/** The bell beside the patient's initial, with the number of new things. Not there while notifications are switched off. */
export function Bell() {
  const [lang] = useLang();
  const en = lang === "en";
  const on = useNotifySettings()?.on;
  const n = ok(useNotificationList())?.unread ?? 0;
  if (!on) return null;
  return (
    <Link href="/notifications" className="nt-bell" aria-label={en ? `Notifications${n ? `, ${n} new` : ""}` : `नोटिफ़िकेशन${n ? `, ${n} नए` : ""}`}>
      <NIco name="bell" />
      {n > 0 && <span className="nt-n">{n > 9 ? "9+" : n}</span>}
    </Link>
  );
}
