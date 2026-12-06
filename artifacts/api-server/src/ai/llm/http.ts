import { LlmError, type LlmProvider, type LlmRequest, type LlmResult } from "./provider.ts";

/**
 * OpenAI-compatible chat-completions provider over plain `fetch`: works with OpenAI, Groq,
 * Together, a local Ollama server, or any endpoint that speaks the same shape. No SDK, so the
 * supply chain stays as small as the rest of this repository.
 */
export class OpenAiProvider implements LlmProvider {
  readonly name = "openai";

  constructor(
    private readonly opts: { apiKey: string; baseUrl: string; model: string; timeoutMs: number },
  ) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const started = Date.now();
    const url = `${this.opts.baseUrl.replace(/\/$/, "")}/chat/completions`;
    const body = {
      model: request.model ?? this.opts.model,
      messages: request.messages,
      temperature: request.temperature ?? 0.4,
      max_tokens: request.maxTokens ?? 900,
    };
    const res = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.opts.apiKey}` },
        body: JSON.stringify(body),
      },
      request.timeoutMs ?? this.opts.timeoutMs,
    ).catch((err: unknown) => {
      throw new LlmError("unavailable", `Language model request failed: ${String(err)}`);
    });
    if (res.status === 429) throw new LlmError("rate-limited", "Language model rate limit reached.");
    if (res.status === 401 || res.status === 403) throw new LlmError("auth", "Language model credentials rejected.");
    if (!res.ok) throw new LlmError("unavailable", `Language model responded ${res.status}.`);
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      model?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = json.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw new LlmError("invalid", "Language model returned no text.");
    return {
      text,
      provider: this.name,
      model: json.model ?? body.model,
      latencyMs: Date.now() - started,
      inputTokens: json.usage?.prompt_tokens,
      outputTokens: json.usage?.completion_tokens,
    };
  }
}

/** Anthropic messages API. Same interface, different envelope and headers. */
export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic";

  constructor(
    private readonly opts: { apiKey: string; baseUrl: string; model: string; timeoutMs: number },
  ) {}

  async complete(request: LlmRequest): Promise<LlmResult> {
    const started = Date.now();
    const url = `${this.opts.baseUrl.replace(/\/$/, "")}/v1/messages`;
    const system = request.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const messages = request.messages.filter((m) => m.role !== "system");
    const body = {
      model: request.model ?? this.opts.model,
      system,
      messages,
      max_tokens: request.maxTokens ?? 900,
      temperature: request.temperature ?? 0.4,
    };
    const res = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": this.opts.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(body),
      },
      request.timeoutMs ?? this.opts.timeoutMs,
    ).catch((err: unknown) => {
      if (err instanceof LlmError) throw err;
      throw new LlmError("unavailable", `Language model request failed: ${String(err)}`);
    });
    if (res.status === 429) throw new LlmError("rate-limited", "Language model rate limit reached.");
    if (res.status === 401 || res.status === 403) throw new LlmError("auth", "Language model credentials rejected.");
    if (!res.ok) throw new LlmError("unavailable", `Language model responded ${res.status}.`);
    const json = (await res.json()) as {
      content?: { type: string; text?: string }[];
      model?: string;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = json.content?.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
    if (typeof text !== "string" || !text.trim()) throw new LlmError("invalid", "Language model returned no text.");
    return {
      text,
      provider: this.name,
      model: json.model ?? body.model,
      latencyMs: Date.now() - started,
      inputTokens: json.usage?.input_tokens,
      outputTokens: json.usage?.output_tokens,
    };
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) throw new LlmError("timeout", `Language model timed out after ${timeoutMs}ms.`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
