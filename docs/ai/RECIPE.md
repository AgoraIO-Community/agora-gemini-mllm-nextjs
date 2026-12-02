---
recipe_version: 0.1.0
recipe_status: stable
extension_points:
  - api.routes
  - prompts.system
  - pipeline.providers
  - ui.conversation
invariants:
  - baseline.sample-derived
  - tokens.rtc-rtm
  - lifecycle.strict-mode
  - transcript.uid-remap
  - thinking-level.validation
stable_contracts:
  - env.required
  - api.token
  - api.invite-agent
  - api.stop-conversation
---

# Quickstart Recipe Profile

> Looking for the Gemini 3.8 Live version? It's on the [gemini-live-3.8](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/gemini-live-3.8) branch. This repo tracks the latest Gemini Live MLLM model.

- Slug: `agora-gemini-mllm-nextjs`
- Name: Gemini 4 Live Voice Agent for Next.js
- Tracks the latest Gemini Live MLLM model (currently Gemini 4 Live). The Gemini 3.8 Live version is on the [`gemini-live-3.8`](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/gemini-live-3.8) branch.

This repo is a reusable quickstart sample for building browser voice-agent experiences with Agora Conversational AI Engine and the Gemini 4 Live model. Live translation has its own quickstart, `agora-gemini-4-live-translate-nextjs`.

## Recipe Role

- Role: `base` quickstart recipe.
- Target audience: developers trying the Gemini 4 Live model in a production-style Next.js voice agent app.
- Reuse model: clone, bind project, run, then customize the thinking level, prompt, or UI.

## Recipe Scope

This base recipe provides a copyable browser voice-agent starter with:

- browser RTC audio and RTM event transport
- server-side token, invite, and stop routes; the optional custom LLM route is unused by this MLLM demo
- one Gemini 4 Live MLLM provider for end-to-end voice (`gemini-4-live`); no separate STT, LLM, or TTS stage
- pre-call thinking-level select, plus in-call, transcript, metrics (empty: metrics flags are not sent), and connection-status UI

## Model and SDK Notes

- `gemini-4-live` follows the SDK's standard Gemini MLLM path: `advanced_features.enable_mllm` merged with `enable_rtm` (never `mllm.enable`, which suppresses RTM `message.metrics`), default URL `https://generativelanguage.googleapis.com`, default voice `Puck`, default audio scenario. The SDK handles endpoint routing from the model name, so the demo does not set URLs, voices, or headers itself.
- **SDK.** `agora-agents` is pinned to the published npm release `2.16.0`, the first release with `GeminiLiveModels.Live4`.
- **agora-token pin.** `agora-token` is pinned to `2.0.6` (package.json and the `overrides` entry in `pnpm-workspace.yaml`) because `agora-agents` 2.16.0 combined with `agora-token` 2.0.7 issues Conversational AI tokens that expire after 1 second. Remove the pin and the override once you use `agora-agents` 2.16.1 or newer.
- `gemini-4-live` gets the shared persona from `lib/agent-persona.ts`: `mllm.greeting_message` (spoken first, before the user talks) and `mllm.params.instructions` (system prompt).
- `gemini-4-live` takes an optional `thinking_level` (`low`, `medium`, `high`), sent as `mllm.params.thinking_level` and omitted when unset (model default); any other value returns `400`. This demo does not send context updates.

## Baseline Implementation Guidance

This demo is derived from the Agora Next.js quickstart. Use its source and progressive disclosure docs as the starting point for further customization.

Do not recreate Agora ConvoAI integration from memory. Provider schemas, SDK builder fields, token behavior, and RTM event details can drift. For a new baseline implementation, follow [L1/L2/from_scratch_bootstrap.md](L1/L2/from_scratch_bootstrap.md) while copying verified patterns from this repo.

## Extension Points

- `api.routes`: add browser-facing routes under `app/api`, with shared request/response types in `types/conversation.ts` when the client consumes them.
- `prompts.system`: edit `AGENT_INSTRUCTIONS` (sent as `mllm.params.instructions`) and `AGENT_GREETING` (sent as `mllm.greeting_message`) in `lib/agent-persona.ts`. Update the pinned text in `scripts/verify-api-contracts.ts` and keep it in step with the Go and Python recipes.
- `pipeline.providers`: configure the single `GeminiLive` provider in `app/api/invite-agent/route.ts`. Use `GeminiLiveModels.Live4`; set `thinkingLevel` only when one is selected.
- `ui.conversation`: customize the pre-call, in-call, transcript, and metrics components. The model ID and thinking-level labels live in `lib/gemini-4-live.ts` (client-safe; must not import `agora-agents`).

## Invariants

- Keep `RtcTokenBuilder.buildTokenWithRtm` for RTM-capable tokens.
- Preserve the working token, invite, RTC, RTM, and transcript flow when customizing this derived demo.
- Preserve StrictMode `isReady` guard for join/mic initialization.
- Preserve UID remap (`uid="0"`) and `INTERRUPTED` message-list inclusion.
- `thinking-level.validation`: validate `thinking_level` server-side (`low`, `medium`, `high`, or unset) and return `400` otherwise; keep the UI select limited to the same list.
- Keep the `lib/gemini-4-live.ts` model ID and thinking levels in sync with the SDK `GeminiLiveModels` and `GeminiThinkingLevels`; `pnpm run verify:api` asserts this.
- Keep documentation synchronized when workflows/contracts change.

## Stable Contracts

- `GET /api/generate-agora-token` returns `{ token, uid, channel }`.
- `POST /api/invite-agent` accepts `{ requester_id, channel_name, model?, thinking_level? }`. `model` must be `gemini-4-live` (the default). `thinking_level` is `low`, `medium`, or `high` (omitted for the model default). Anything else returns `400`. It returns the agent id/state payload.
- `POST /api/stop-conversation` accepts `{ agent_id }`, stops the agent through the SDK, and treats already-stopping sessions as success.
- Required env vars are `NEXT_PUBLIC_AGORA_APP_ID`, `NEXT_AGORA_APP_CERTIFICATE`, and server-only `GOOGLE_API_KEY`. No other secrets.
- `components/LandingPage.tsx` owns pre-call bootstrap and RTM client lifecycle.
- `components/ConversationComponent.tsx` owns joined-session RTC/toolkit lifecycle.
- `lib/conversation.ts` owns transcript normalization helpers.

## Internal / Subject to Change

- Visual styling and copy in the quickstart UI.
- The model ID, voice defaults, and the greeting/prompt text; update `lib/gemini-4-live.ts` or `lib/agent-persona.ts`, docs, and checks when changing them. The persona text is shared with the Go and Python recipes.
- Connection issue display heuristics and metric chip presentation.

## Consumer Onboarding Recipe

1. Install the demo dependencies with `pnpm install`.
2. Copy `.env.local.example` to `.env.local` and set `NEXT_PUBLIC_AGORA_APP_ID`, `NEXT_AGORA_APP_CERTIFICATE`, and `GOOGLE_API_KEY` in `.env.local`.
3. Run `pnpm run doctor` and `pnpm dev`; Next chooses an available port.
4. Validate with `pnpm run lint`, `pnpm run typecheck`, `pnpm run verify:api`, and `pnpm run build` (or `pnpm run verify`) before sharing modifications.
5. Customize agent behavior and UI using the supported surfaces above.

## Verification

- `pnpm run lint`, `pnpm run typecheck`, `pnpm run verify:api`, `pnpm run build`: safe without live credentials. `verify:api` mocks session start and checks validation, the thinking level, SDK default URL/voice, and the stop route.
- `pnpm run doctor` / `pnpm run verify`: need all three values in `.env.local`.
- `node --import tsx scripts/live-gemini-smoke.ts`: starts and stops real `gemini-4-live` agents. Incurs usage; run only when live testing is intended.
