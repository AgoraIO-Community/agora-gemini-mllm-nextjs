// Client-safe constants for the Gemini 4 Live model.
// This module must not import `agora-agents` (server-only). The invite route
// checks these IDs against `GeminiLiveModels` from the SDK, and
// `pnpm run verify:api` asserts that they stay in sync.
//
// This recipe is conversational only. Live translation has its own quickstart:
// https://github.com/AgoraIO-Community/agora-gemini-4-live-translate-nextjs

export const GEMINI_4_LIVE_MODEL = 'gemini-4-live' as const;

export type Gemini4LiveModel = typeof GEMINI_4_LIVE_MODEL;

// Thinking levels for gemini-4-live, sent as `mllm.params.thinking_level`.
// Leaving it unset omits the param so the model uses its own default. The
// invite route checks these against `GeminiThinkingLevels` from the SDK, and
// `pnpm run verify:api` asserts that the two lists stay in sync.
export const THINKING_LEVELS = ['low', 'medium', 'high'] as const;

export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

export const THINKING_LEVEL_LABELS: Record<ThinkingLevel, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export function isThinkingLevel(value: unknown): value is ThinkingLevel {
  return typeof value === 'string' && (THINKING_LEVELS as readonly string[]).includes(value);
}
