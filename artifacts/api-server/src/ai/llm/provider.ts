/**
 * Model-independent provider interface. Every engine above this file talks to `LlmProvider`;
 * swapping OpenAI, Anthropic, an open-weight model behind Ollama, or the offline mock never
 * changes a single line of prompt, safety or memory code.
 */

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmRequest {
  messages: LlmMessage[];
  /** Overrides the configured model for this call (used by evals). */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface LlmResult {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
}

/** Why a call failed, so routes can answer honestly instead of inventing a reply. */
export type LlmErrorCode = "unavailable" | "rate-limited" | "auth" | "invalid" | "timeout";

export class LlmError extends Error {
  constructor(
    readonly code: LlmErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export interface LlmProvider {
  readonly name: string;
  complete(request: LlmRequest): Promise<LlmResult>;
}
