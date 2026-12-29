import type { Me, OfferCard } from "@kynex/api-client-react";
import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useLang } from "../../lib/lang.ts";
import { useNotifySettings, useSaveNotify } from "../../lib/notify.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { NIco } from "../next/NIco.tsx";

const sellerText = (o: OfferCard, en: boolean) => (o.seller === "shop" ? (en ? "Offer from the Kynex shop" : "Kynex शॉप का ऑफ़र") : en ? "Offer from QI Spine" : "QI Spine का ऑफ़र");

/**
 * "Services and products", at the foot of Care only (approved 26 Dec 2026). The invitation until it is answered, then
 * one offer at a time for those who said yes. The server gives neither to anyone under 18, nor for a week after a
 * safety message. An offer never appears in a session, on the camera, in the sign-up or beside a safety message.
 */
export function Offers({ me }: { me: Me }) {
  const [lang] = useLang();
  const en = lang === "en";
  const s = useNotifySettings();
  const { save, busy, error } = useSaveNotify();
  const [, navigate] = useLocation();
  // A tap on an offer in the list comes here as /care?offer=<id>.
  const asked = new URLSearchParams(useSearch()).get("offer");
  const [open, setOpen] = useState(false);
  const offer = s?.offer;
  if (!s?.on || (!s.inviteOffers && !offer)) return null;
  const showing = !!offer && (open || asked === offer.id);
  const close = () => {
    setOpen(false);
    if (asked) navigate("/care", { replace: true });
  };
  return (
    <>
      <p className="nx-lbl">{en ? "Services and products" : "सर्विस और प्रोडक्ट"}</p>
      <section className="card nx-card nt-offer">
        {offer ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="nt-tag">{sellerText(offer, en)}</span>
              <button type="button" className="nt-link" disabled={busy} onClick={() => void save({ hideOffer: offer.id })}>
                {en ? "Hide" : "हटाएँ"}
              </button>
            </div>
            <h3>{en ? offer.title : offer.titleHi}</h3>
            <p>{en ? offer.line : offer.lineHi}</p>
            <div className="nt-two">
              <button type="button" className="nx-sb" onClick={() => setOpen(true)}>
                {en ? "See more" : "और देखें"}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 className="!mt-0">{en ? "Hear about services and products?" : "सर्विस और प्रोडक्ट के बारे में बताएँ?"}</h3>
            <p>{en ? "At most one a week. Off until you say yes." : "हफ़्ते में ज़्यादा से ज़्यादा एक। आपके हाँ कहने तक बंद।"}</p>
            <div className="nt-two">
              <button type="button" className="nx-pb" disabled={busy} onClick={() => void save({ offers: true })}>
                {en ? "Turn on offers" : "ऑफ़र चालू करें"}
              </button>
              <button type="button" className="nx-sb" disabled={busy} onClick={() => void save({ offers: false })}>
                {en ? "No, thanks" : "नहीं, रहने दीजिए"}
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="mt-2 !text-bad">
            {error}
          </p>
        )}
      </section>
      {showing && (
        <Sheet onClose={close} label={en ? offer.title : offer.titleHi}>
          <div className="flex items-center justify-between gap-2">
            <span className="nt-tag">{sellerText(offer, en)}</span>
            <button type="button" className="nt-link" onClick={close}>
              {en ? "Close" : "बंद करें"}
            </button>
          </div>
          <h3 className="mt-3">{en ? offer.title : offer.titleHi}</h3>
          <p className="nx-sub mt-2">{en ? offer.more : offer.moreHi}</p>
          {offer.seller === "centre" && me.origin === "centre" && (
            <div className="nx-row mt-3">
              <span className="chip">
                <NIco name="pin" />
              </span>
              <span className="rl">
                {en ? "Your centre" : "आपका सेंटर"}
                <small>{me.clinic.name}</small>
              </span>
            </div>
          )}
          <button type="button" className="nx-pb mt-4" onClick={() => navigate(offer.link)}>
            {offer.action === "choose_time" ? (en ? "Choose a time" : "टाइम चुनिए") : en ? "See it in the shop" : "शॉप में देखिए"}
          </button>
          <button type="button" className="nx-txtb" disabled={busy} onClick={() => void save({ offers: false }).then((ok) => ok && close())}>
            {en ? "Turn off offers" : "ऑफ़र बंद करें"}
          </button>
        </Sheet>
      )}
    </>
  );
}
