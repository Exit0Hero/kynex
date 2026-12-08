import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A local OpenAI-compatible endpoint used as a *scripted stand-in* for a real model.
 *
 * Why this exists: the eval needs the REAL provider code path (src/ai/llm/http.ts) — exact
 * system prompts, real timeouts, real error handling — without an external API key. It is
 * explicitly NOT a language model: completions are scripted, so any result that depends on
 * model prose is labelled as scripted-stub, never as model behaviour.
 *
 * It also lets a runner feed deliberately unsafe completions through the pipeline to prove
 * the post-generation audit actually replaces them.
 */

export interface CapturedRequest {
  url: string;
  at: number;
  /** The completion body the server replied with — lets runners count completion tokens. */
  lastCompletion?: string;
  body: {
    model?: string;
    messages?: { role: string; content: string }[];
    max_tokens?: number;
    temperature?: number;
  };
}

export interface ScriptedReply {
  content: string;
  promptTokens?: number;
  completionTokens?: number;
}

export interface CaptureServer {
  /** Base URL to pass as AI_LLM_BASE_URL (the provider appends /chat/completions). */
  baseUrl: string;
  requests: CapturedRequest[];
  /** Replace the scripted completion from now on. */
  script: (reply: ScriptedReply) => void;
  /** Force the next N requests to fail with this HTTP status (provider failure paths). */
  failNext: (count: number, status: number) => void;
  /** Artificial response delay in ms — simulates a real model's latency for benchmarks. */
  setDelay: (ms: number) => void;
  close: () => Promise<void>;
}

const estTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

export async function startCaptureServer(defaultReply = "I've noted that. What would you like to do next?"): Promise<CaptureServer> {
  const requests: CapturedRequest[] = [];
  let scripted: ScriptedReply = { content: defaultReply };
  let failCount = 0;
  let failStatus = 500;
  let delayMs = 0;

  const server: Server = createServer((req, res) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      let body: CapturedRequest["body"] = {};
      try {
        body = JSON.parse(data || "{}") as CapturedRequest["body"];
      } catch {
        /* keep empty body */
      }
      requests.push({ url: req.url ?? "", at: Date.now(), body });

      const respond = () => {
        if (failCount > 0) {
          failCount -= 1;
          res.statusCode = failStatus;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: { message: "scripted failure" } }));
          return;
        }

        const prompt = (body.messages ?? []).map((m) => m.content).join("\n");
        const entry = requests[requests.length - 1]!;
        entry.lastCompletion = scripted.content;
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            id: "capture-stub",
            object: "chat.completion",
            model: body.model ?? "capture-stub",
            choices: [{ index: 0, message: { role: "assistant", content: scripted.content }, finish_reason: "stop" }],
            usage: {
              prompt_tokens: scripted.promptTokens ?? estTokens(prompt),
              completion_tokens: scripted.completionTokens ?? estTokens(scripted.content),
            },
          }),
        );
      };
      // Artificial latency: stands in for a real model's response time in benchmarks.
      if (delayMs > 0) setTimeout(respond, delayMs);
      else respond();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;

  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    requests,
    script: (reply) => (scripted = reply),
    failNext: (count, status) => {
      failCount = count;
      failStatus = status;
    },
    setDelay: (ms) => {
      delayMs = Math.max(0, ms);
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
