import type Anthropic from "@anthropic-ai/sdk";

// US dollars per million tokens: input, output. Haiku 5.5 costs 5 times more once a prompt passes 100K tokens.
const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-6": [2, 10],
  "claude-opus-5-6": [4, 20],
};
const LONG_HAIKU: [number, number] = [0.5, 2.5];
const PER_SEARCH = 0.01;

/** Adds up what a run costs. An unknown model is counted at the Opus price, so the limit errs on the safe side. */
export class CostMeter {
  usd = 0;

  add(model: string, usage: Anthropic.Beta.BetaUsage): void {
    const cacheWrite = usage.cache_creation_input_tokens ?? 0;
    const cacheRead = usage.cache_read_input_tokens ?? 0;
    const long = model === "claude-haiku-5-5" && usage.input_tokens + cacheWrite + cacheRead > 100_000;
    const [input, output] = long ? LONG_HAIKU : PRICES[model] ?? PRICES["claude-opus-5-6"];
    this.usd +=
      ((usage.input_tokens + cacheWrite * 1.25 + cacheRead * 0.1) * input + usage.output_tokens * output) / 1_000_000 +
      (usage.server_tool_use?.web_search_requests ?? 0) * PER_SEARCH;
  }
}
