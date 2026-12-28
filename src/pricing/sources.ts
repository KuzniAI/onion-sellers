import { clinePassSource } from "../clinepass/source.ts";
import { cloudflareWorkersAiSource } from "../cloudflare-workers-ai/source.ts";
import { copilotSource } from "../copilot/source.ts";
import { cursorSource } from "../cursor/source.ts";
import { llmGatewaySource } from "../llmgateway/source.ts";
import { mistralVibeSource } from "../mistral-vibe/source.ts";
import { openCodeGoSource } from "../opencode-go/source.ts";
import { openCodeZenSource } from "../opencode-zen/source.ts";
import { openRouterSource } from "../openrouter/source.ts";
import { radiusSource } from "../radius/source.ts";
import { vercelAiGatewaySource } from "../vercel-ai-gateway/source.ts";
import type { PricingSource } from "./source.ts";

// Every provider the pipeline refreshes and scores, in display order: lexicographic by
// display name.
export const pricingSources: PricingSource<unknown>[] = [
  clinePassSource,
  cloudflareWorkersAiSource,
  copilotSource,
  cursorSource,
  llmGatewaySource,
  mistralVibeSource,
  openCodeGoSource,
  openCodeZenSource,
  openRouterSource,
  radiusSource,
  vercelAiGatewaySource,
];
