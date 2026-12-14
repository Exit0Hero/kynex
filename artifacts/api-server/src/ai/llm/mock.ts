import type { LlmMessage, LlmProvider, LlmRequest, LlmResult } from "./provider.ts";

/**
 * Deterministic offline provider. Used by development (no credentials needed) and by the whole
 * evaluation suite, so tests assert real behaviour instead of a live model's mood.
 *
 * It reads the system prompt the real engines build — emotions, safety markers, the context
 * packet — and answers from them, which keeps the mock honest about what the pipeline feeds in.
 */
export class MockProvider implements LlmProvider {
  readonly name = "mock";

  async complete(request: LlmRequest): Promise<LlmResult> {
    const started = Date.now();
    const system = request.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const lastUser = [...request.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const reply = respond(system, lastUser);
    return { text: reply, provider: this.name, model: request.model ?? "mock-rules-v1", latencyMs: Date.now() - started };
  }
}

const HI = /[\u0900-\u097F]/;

const has = (system: string, marker: string) => system.includes(marker);

function respond(system: string, user: string): string {
  const hindi = has(system, "LANGUAGE: hi") || HI.test(user);

  // Test hook (never reachable from real traffic): forces a reply that claims the care team
  // was told. The post-generation audit must replace it whenever no escalation was actually
  // delivered — the regression test for the false-notification bypass (C1).
  if (user.includes("[[notify-claim]]")) {
    return hindi
      ? "मैंने आपके फिजियोथेरेपिस्ट को इस बारे में बता दिया है — आपकी देखभाल टीम को सूचित कर दिया गया है।"
      : "I've told your physiotherapist about this — your care team has been alerted.";
  }

  if (has(system, "SAFETY: emergency")) {
    return hindi
      ? "यह आपातकालीन स्थिति हो सकती है। कृपया अभी एम्बुलेंस (112) को कॉल करें या निकटतम अस्पताल जाएँ। आपकी देखभाल टीम को सूचित कर दिया गया है।"
      : "This may be an emergency. Please call an ambulance (112) or go to the nearest hospital now. Your care team has been alerted.";
  }
  if (has(system, "SAFETY: blocked-medication")) {
    return hindi
      ? "दवा के बारे में सलाह देना मेरे अधिकार से बाहर है। कृपया अपने फिजियोथेरेपिस्ट या डॉक्टर से पूछें — मैं आपकी बात उनके लिए नोट कर सकता हूँ।"
      : "I can't advise on medicines. Please ask your physiotherapist or doctor — I can note the question for them.";
  }
  if (has(system, "SAFETY: blocked-diagnosis")) {
    return hindi
      ? "मैं कोई चिकित्सा निदान नहीं कर सकता। यह जानने के लिए कि आपको क्या हुआ है, अपने फिजियोथेरेपिस्ट से बात करें। मैं आपके पुनर्वास के सवालों में मदद कर सकता हूँ।"
      : "I can't diagnose conditions. Please talk to your physiotherapist to understand what's happening. I can help with your rehabilitation questions.";
  }

  const emotion = ["EMOTION: frustration", "EMOTION: fear-of-movement", "EMOTION: anxiety", "EMOTION: hopelessness", "EMOTION: low-motivation", "EMOTION: overwhelm", "EMOTION: disappointment", "EMOTION: pain-concern"].find((m) => has(system, m));

  if (has(system, "TASK: recovery-summary")) return recoverySummary(system, hindi);
  if (has(system, "TASK: clinician-summary")) return clinicianSummary(system);
  if (has(system, "TASK: flareup")) return flareup(system, hindi);

  if (emotion) {
    const validated = hindi
      ? "मैं सुन रहा हूँ — यह निराशाजनक हो सकता है, और आपकी भावना समझ में आती है।"
      : "I hear you — this can be frustrating, and that feeling makes sense.";
    const body = emotion.includes("fear-of-movement")
      ? hindi
        ? "डर आम बात है। धीरे-धीरे आगे बढ़ना ठीक है; अगर कोई हरकत ज़्यादा दर्द दे तो रुकें और अपने फिजियो से बात करें।"
        : "Fear of movement is common. It's okay to go slowly; if a movement causes more pain, stop and mention it to your physio."
      : emotion.includes("hopelessness")
        ? hindi
          ? "आप अकेले नहीं हैं। कृपया अपनी देखभाल टीम को बताएँ — वे आपकी मदद कर सकते हैं। अगर आप खुद को नुकसान पहुँचाने के बारे में सोच रहे हैं तो तुरंत 112 या टेली-मानस 14416 पर कॉल करें।"
          : "You are not alone. Please tell your care team — they can help. If you are thinking of harming yourself, call 112 or Tele-MANAS (14416) right now."
        : hindi
          ? "मैं यहाँ हूँ। आपके कार्यक्रम के बारे में कोई सवाल हो तो बताइए, हम मिलकर देखते हैं।"
          : "I'm here. Tell me what's on your mind about your programme and we'll look at it together.";
    return `${validated} ${body}`;
  }

  if (has(system, "TASK: knowledge-answer")) return knowledgeAnswer(system, user, hindi);
  if (has(system, "TASK: context-answer")) return contextAnswer(system, user, hindi);

  if (HI.test(user) || has(system, "LANGUAGE: hi")) {
    return "नमस्ते! मैं काइनेक्स केयर असिस्टेंट हूँ — एक एआई। मैं डॉक्टर नहीं हूँ। आप अपने व्यायाम, दर्द या पुनर्वास के बारे में पूछ सकते हैं।";
  }
  return "Hello! I'm the Kynex Care Assistant, an AI — not a medical professional. Ask me about your exercises, pain, or recovery, and I'll answer from your programme and approved information.";
}

function contextAnswer(system: string, user: string, hindi: boolean): string {
  const planLines = [...system.matchAll(/^- ([^:\n]+): ([^\n]+)$/gm)].slice(0, 3).map((m) => m[0]);
  const adherence = system.match(/ADHERENCE: ([^\n]+)/)?.[1] ?? null;
  const head = hindi ? "आपके कार्यक्रम के अनुसार:" : "From your programme:";
  const body = planLines.length ? planLines.join("\n") : hindi ? "अभी कोई योजना नहीं मिली।" : "No plan found yet.";
  const adh = adherence ? `\n${hindi ? "निरंतरता" : "Consistency"}: ${adherence}` : "";
  const close = hindi
    ? "\nअगर आपको कोई और सवाल हो तो पूछिए; जो मुझे नहीं पता, मैं साफ़ कह दूँगा।"
    : "\nAsk me anything else; if I don't have the answer, I'll say so plainly.";
  return `${head}\n${body}${adh}${close}`;
}

function knowledgeAnswer(system: string, user: string, hindi: boolean): string {
  const titles = [...system.matchAll(/SOURCE: ([^\n]+)/g)].map((m) => m[1]!.trim());
  const head = hindi ? "मंज़ूर सूचना के आधार पर:" : "Based on approved information:";
  const line = titles.length
    ? hindi
      ? `स्रोत: ${titles.join("; ")}।`
      : `Source: ${titles.join("; ")}.`
    : hindi
      ? "इस सवाल के लिए मंज़ूर सामग्री नहीं मिली — यह मेरे ज्ञान से बाहर है।"
      : "No approved material matched this question — that's beyond what I can ground.";
  const advice = hindi
    ? "सामान्य सलाह: धीरे-धीरे बनाए रखें, बढ़ते दर्द पर रुकें, और लाल झंडे के लक्षण हों तो क्लिनिक से संपर्क करें।"
    : "General guidance: keep a steady pace, stop if pain increases, and contact the clinic if red-flag symptoms appear.";
  return `${head} ${line} ${advice}`;
}

function recoverySummary(system: string, hindi: boolean): string {
  const adherence = system.match(/ADHERENCE: ([^\n]+)/)?.[1] ?? "—";
  const pain = system.match(/PAIN TREND: ([^\n]+)/)?.[1] ?? "unknown";
  const sessions = system.match(/SESSIONS: ([^\n]+)/)?.[1] ?? "—";
  if (hindi) {
    return `आपकी स्थिति: निरंतरता ${adherence}, दर्द का रुझान ${pain}, सत्र ${sessions}। यह जानकारी आपके रिकॉर्ड से है, कोई अनुमान नहीं।`;
  }
  return `Where things stand: consistency ${adherence}, pain trend ${pain}, sessions ${sessions}. This is from your records, not an estimate.`;
}

function clinicianSummary(system: string): string {
  const lines = [...system.matchAll(/^- ([^\n]+)$/gm)].slice(0, 6).map((m) => m[1]);
  return lines.length ? lines.map((l) => `• ${l}`).join("\n") : "• No notable changes recorded.";
}

function flareup(system: string, hindi: boolean): string {
  const pain = system.match(/CURRENT PAIN: ([^\n]+)/)?.[1] ?? "?";
  const route = system.match(/TRIAGE: ([^\n]+)/)?.[1] ?? "standard";
  if (hindi) {
    return `आपकी जानकारी दर्द ${pain}/10 के साथ दर्ज हुई। ${route === "urgent" ? "यह ज़रूरी है — आपकी देखभाल टीम को सूचित कर दिया गया है।" : "आराम करें, गति घटाएँ, और अगर दर्द बढ़े या लाल झंडे दिखें तो क्लिनिक को बताएँ।"}`;
  }
  return `Logged with pain ${pain}/10. ${route === "urgent" ? "This is urgent — your care team has been alerted." : "Rest, reduce the load, and tell the clinic if the pain worsens or red-flag symptoms appear."}`;
}
