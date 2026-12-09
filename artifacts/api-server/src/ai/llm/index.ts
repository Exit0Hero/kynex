import { config } from "../../config.ts";
import { AnthropicProvider, OpenAiProvider } from "./http.ts";
import { MockProvider } from "./mock.ts";
import type { LlmProvider } from "./provider.ts";

export { LlmError, type LlmMessage, type LlmProvider, type LlmRequest, type LlmResult } from "./provider.ts";

/**
 * The provider selected by `AI_LLM_PROVIDER`. Development and tests default to the offline
 * mock so the app works with no credentials; production defaults to "none configured", which
 * makes the AI routes answer 503 instead of silently inventing replies.
 */
export function currentProvider(): LlmProvider | null {
  switch (config.ai.provider) {
    case "mock":
      return new MockProvider();
    case "openai":
      return new OpenAiProvider({
        apiKey: config.ai.apiKey,
        baseUrl: config.ai.baseUrl || "https://api.openai.com/v1",
        model: config.ai.model || "gpt-4o-mini",
        timeoutMs: config.ai.timeoutMs,
      });
    case "anthropic":
      return new AnthropicProvider({
        apiKey: config.ai.apiKey,
        baseUrl: config.ai.baseUrl || "https://api.anthropic.com",
        model: config.ai.model || "claude-sonnet-4-5",
        timeoutMs: config.ai.timeoutMs,
      });
    default:
      return null;
  }
}

/** Is a real (or mock) model reachable at all? Used by the routes to answer honestly. */
export const providerConfigured = () => currentProvider() !== null;
