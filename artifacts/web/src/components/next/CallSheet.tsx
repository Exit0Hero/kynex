import { clinicPhone, clinicPhoneText } from "../../lib/clinic.ts";
import { Sheet } from "../../pages/PatientHome.tsx";
import { NIco } from "./NIco.tsx";

/**
 * "Call my physio" (the project head, 18 Dec 2026), as drawn: "Call your physio?", the clinic's number, and one button
 * that hands the call to the phone. Kynex never listens to or records it. While no clinic number is set (lib/clinic.ts)
 * the sheet says the number is coming soon and offers Message instead. The voice command opens this same sheet.
 */
export function CallSheet({ en, clinic, onClose, onMessage }: { en: boolean; clinic: string; onClose: () => void; onMessage: () => void }) {
  const number = clinicPhone();
  return (
    <Sheet onClose={onClose} label={en ? "Call your physio" : "फ़िज़ियो को कॉल करें"}>
      <span className="grid size-[54px] place-items-center rounded-[17px] bg-accent-50 text-accent-600">
        <NIco name="phone" size={26} />
      </span>
      <h3 className="mt-3">{en ? "Call your physio?" : "फ़िज़ियो को कॉल करें?"}</h3>
      {number ? (
        <>
          <p className="nx-sub mt-1.5">
            {en ? `This rings the ${clinic} clinic on ` : `इससे ${clinic} क्लिनिक को कॉल जाएगा: `}
            <b>{clinicPhoneText()}</b>
            {en ? ". Your phone makes the call. Kynex does not listen to it or record it." : "। कॉल आपके फ़ोन से लगेगा। Kynex इसे न सुनता है, न रिकॉर्ड करता है।"}
          </p>
          <div className="nx-two">
            <a href={`tel:${number}`} className="nx-pb" onClick={onClose}>
              <NIco name="phone" />
              {en ? "Call now" : "अभी कॉल करें"}
            </a>
            <button type="button" className="nx-sb" onClick={onClose}>
              {en ? "Not now" : "अभी नहीं"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="nx-sub mt-1.5">
            {en ? "The clinic's number is coming soon. Until then, send your physio a message." : "क्लिनिक का नंबर जल्द आ रहा है। तब तक अपने फ़िज़ियो को संदेश भेजें।"}
          </p>
          <div className="nx-two">
            <button type="button" className="nx-pb" onClick={onMessage}>
              <NIco name="chat" />
              {en ? "Message" : "संदेश"}
            </button>
            <button type="button" className="nx-sb" onClick={onClose}>
              {en ? "Not now" : "अभी नहीं"}
            </button>
          </div>
        </>
      )}
      <p className="nx-sub mt-3 !text-[13px]">{en ? "In an emergency, call 112." : "इमरजेंसी में 112 पर कॉल करें।"}</p>
    </Sheet>
  );
}
