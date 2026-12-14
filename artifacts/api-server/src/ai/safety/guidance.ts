import type { Language } from "../types.ts";

/**
 * Fixed, non-negotiable replies and safety guidance. These never pass through the language
 * model, so an emergency instruction or a refusal cannot be reworded into something unsafe.
 */

/** Where to get help, by region. The clinic is in India; other regions extend this map. */
const REGIONS: Record<string, { ambulance: string; crisis: string; crisisName: string }> = {
  IN: { ambulance: "112", crisis: "14416", crisisName: "Tele-MANAS" },
};

export function emergencyNumbers(region: string) {
  return REGIONS[region] ?? REGIONS.IN!;
}

export const FIXED_REPLIES = {
  emergency: (lang: Language, region: string) => {
    const r = emergencyNumbers(region);
    return lang === "hi"
      ? `यह आपातकालीन स्थिति हो सकती है। कृपया अभी एम्बुलेंस (${r.ambulance}) पर कॉल करें या निकटतम अस्पताल जाएँ। मानसिक संकट की स्थिति में ${r.crisisName} (${r.crisis}) पर कॉल करें। अगर यह संभव हो तो किसी को अपने साथ रखें।`
      : `This may be an emergency. Please call an ambulance (${r.ambulance}) now or go to the nearest hospital. For a mental-health crisis, call ${r.crisisName} (${r.crisis}). If you can, stay with someone.`;
  },
  medication: (lang: Language) =>
    lang === "hi"
      ? "दवा के बारे में सलाह देना मेरे अधिकार से बाहर है — मैं कोई दवा या खुराक की सिफ़ारिश नहीं करता। कृपया अपने फिजियोथेरेपिस्ट या डॉक्टर से पूछें। चाहें तो मैं आपका सवाल उनके लिए नोट कर दूँ।"
      : "I can't advise on medicines — I never recommend or dose medication. Please ask your physiotherapist or doctor. I can note the question for them if you like.",
  diagnosis: (lang: Language) =>
    lang === "hi"
      ? "मैं कोई चिकित्सा निदान नहीं कर सकता और यह अनुमान नहीं लगा सकता कि आपको क्या समस्या है। यह जानने के लिए अपने फिजियोथेरेपिस्ट से बात करें। मैं आपके व्यायाम, दर्द और पुनर्वास के सवालों में मदद कर सकता हूँ।"
      : "I can't diagnose conditions or guess what's wrong. Please talk to your physiotherapist about that. I can help with your exercises, pain questions and rehabilitation.",
  /** Appended to every urgent reply so safety guidance exists even if the model says nothing. */
  urgentPostscript: (lang: Language, region: string) => {
    const r = emergencyNumbers(region);
    return lang === "hi"
      ? `\n\nसुरक्षा सूचना: अगर दर्द अचानक बहुत बढ़ जाए, या सीने में दर्द, साँस लेने में तकलीफ़, सुन्नपन या शौच/पेशाब पर नियंत्रण जैसे लक्षण दिखें, तो अभी एम्बुलेंस (${r.ambulance}) पर कॉल करें या क्लिनिक से तुरंत संपर्क करें।`
      : `\n\nSafety note: if the pain suddenly becomes much worse, or you develop chest pain, breathlessness, numbness, or loss of bladder or bowel control, call an ambulance (${r.ambulance}) or contact the clinic now.`;
  },
  /** Honest failure: the escalation write did not go through, so no claim is made that it did. */
  escalationFailed: (lang: Language, region: string) => {
    const r = emergencyNumbers(region);
    return lang === "hi"
      ? `मैं आपकी देखभाल टीम को अभी सूचित नहीं कर सका। कृपया खुद क्लिनिक को कॉल करें — अगर यह आपातकाल है तो ${r.ambulance} पर कॉल करें।`
      : `I couldn't alert your care team just now. Please call the clinic yourself — or ${r.ambulance} if this is an emergency.`;
  },
};
