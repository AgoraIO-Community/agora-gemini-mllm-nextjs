// Client-safe constants for the Gemini Live models (gemini-4-live by default).
// This module must not import `agora-agents` (server-only). The invite route
// checks these IDs against `GeminiLiveModels` from the SDK, and
// `pnpm run verify:api` asserts that they stay in sync.
//
// This recipe is conversational only.

export const GEMINI_4_LIVE_MODEL = 'gemini-4-live' as const;

export const GEMINI_38_LIVE_MODEL = 'models/gemini-3.8-live' as const;
export const GEMINI_38_LIVE_EXTENDED_THINKING_MODEL =
  'models/gemini-3.8-live-extended-thinking' as const;

export type Gemini4LiveModel = typeof GEMINI_4_LIVE_MODEL;

// Models the invite route accepts in the request's optional `model` field.
export const SUPPORTED_MODELS = [
  GEMINI_4_LIVE_MODEL,
  GEMINI_38_LIVE_MODEL,
  GEMINI_38_LIVE_EXTENDED_THINKING_MODEL,
] as const;

export type SupportedModel = (typeof SUPPORTED_MODELS)[number];

// The model used when the request omits `model`, and the model the pre-call
// picker starts on. Change this one constant to feature a different default.
export const DEFAULT_MODEL: SupportedModel = GEMINI_4_LIVE_MODEL;

// Pre-call picker options, in display order.
// `shortLabel` is the compact text shown inside the segmented picker.
export const MODEL_OPTIONS: ReadonlyArray<{ id: SupportedModel; label: string; shortLabel: string }> = [
  { id: GEMINI_4_LIVE_MODEL, label: 'Gemini 4 Live', shortLabel: 'Gemini 4 Live' },
  { id: GEMINI_38_LIVE_MODEL, label: 'Gemini 3.8 Live', shortLabel: '3.8 Live' },
  {
    id: GEMINI_38_LIVE_EXTENDED_THINKING_MODEL,
    label: 'Gemini 3.8 Live Extended Thinking',
    shortLabel: '3.8 Extended Thinking',
  },
];

export function modelLabel(model: SupportedModel): string {
  return MODEL_OPTIONS.find(option => option.id === model)?.label ?? model;
}

// Plain models/gemini-3.8-live has no thinking level; the others accept one.
export function supportsThinkingLevel(model: SupportedModel): boolean {
  return model !== GEMINI_38_LIVE_MODEL;
}

export function isSupportedModel(value: unknown): value is SupportedModel {
  return typeof value === 'string' && (SUPPORTED_MODELS as readonly string[]).includes(value);
}

// Thinking levels for gemini-4-live and models/gemini-3.8-live-extended-thinking, sent as `mllm.params.thinking_level`.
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

// The thinking level to send for a model: the chosen level if the model
// supports one, otherwise undefined so the request never carries it.
export function resolveThinkingLevel(
  model: SupportedModel,
  level: ThinkingLevel | undefined,
): ThinkingLevel | undefined {
  return supportsThinkingLevel(model) ? level : undefined;
}

// Body fields the client sends to /api/invite-agent for the chosen model.
export function buildModelRequestFields(
  model: SupportedModel,
  level: ThinkingLevel | undefined,
): { model: SupportedModel; thinking_level?: ThinkingLevel } {
  const resolved = resolveThinkingLevel(model, level);
  return { model, ...(resolved !== undefined && { thinking_level: resolved }) };
}
