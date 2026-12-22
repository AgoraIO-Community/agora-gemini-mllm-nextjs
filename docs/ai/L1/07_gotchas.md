# 07 Gotchas

> High-impact pitfalls that regularly break session startup, transcript rendering, or lifecycle cleanup.

## Critical Runtime Pitfalls

- Using RTC-only token generation breaks RTM login and transcript/state events.
- Removing `isReady` guard can trigger StrictMode double-initialization and duplicate/missing tracks.
- Manual `client.leave()` conflicts with `useJoin` cleanup contract.
- Manual `localMicrophoneTrack.close()` conflicts with hook-owned lifecycle.

## Transcript Pitfalls

- Not remapping toolkit `uid="0"` causes user turns to render as agent turns.
- Dropping `INTERRUPTED` from message history can keep transcript panel from auto-opening on first interrupted turn.
- Skipping punctuation/timestamp normalization creates inconsistent transcript readability and issue time ordering.

## Agent Startup Pitfalls

- Missing `NEXT_PUBLIC_AGORA_APP_ID`/`NEXT_AGORA_APP_CERTIFICATE` yields hard 500s on token/invite/stop routes.
- Keep `DEFAULT_AGENT_UID` aligned between the invite route and browser client.
- RTM subscription failures may only surface through SAL status or raw signaling fallback events.
- `thinking_level` is sent only when selected; any value other than `low`, `medium`, or `high` returns `400`.
- The route accepts `models/gemini-live-duplex-1` (default), `models/gemini-live-1`, `gemini-4-live`, `models/gemini-3.8-live` and `models/gemini-3.8-live-extended-thinking`; any other `model` returns `400`. `thinking_level` with `models/gemini-3.8-live` returns `400`.
- The pre-call UI hides the thinking-level step slider for `models/gemini-3.8-live` and clears the level when the user switches to it. Send the request fields through `buildModelRequestFields`, not by hand, so plain 3.8 never carries a level.
- Gemini Live Duplex 1 (`models/gemini-live-duplex-1`) is English (en-US) only, server VAD only, with no conversation history or text input and prebuilt voices only. It is built with `GeminiLiveDuplex` (vendor `gemini_duplex`), not `GeminiLive`; `new GeminiLive({ model: 'models/gemini-live-duplex-1' })` throws. The SDK always sends server VAD and the Interactions URL. The route sends no language, voice, Google Search, history or text-input setting for it. The greeting (`agent.greeting`) is sent for every model, including this one. Do not add those settings for this model. Read the Live 1 and Duplex 1 IDs from the SDK constants (`GeminiLiveModels`, `GeminiLiveDuplexModels`).
- Stop is a separate stateless request by session ID: `client.sessions.stop({ agentSessionId })` (v3 `sessions/{id}:stop`). It needs no feature header for any model. 404 `TaskNotFound` and 409 `TaskNotRunning`/`TaskConflict` count as already stopped. Do not hand-roll URLs or headers.
- `agora-agents` 3.0.0 drops `thinking_level` for plain `models/gemini-3.8-live`; the route rejects one with a `400`.

## Frontend Lifecycle Pitfalls

- Initializing toolkit before `joinSuccess` often causes missing subscriptions.
- Tying mic track creation directly to mute state can break visualizer audio graph.
- Failing to teardown RTM client on session end leaks subscriptions and stale events.

## Docs/Process Pitfalls

- Changing `components/` or `app/api/` without syncing README/GUIDE/TEXT_STREAMING/AGENTS leads to stale operator guidance.
- Updating workflows/contracts without updating `docs/ai/L1` and L0 `Last Reviewed` breaks progressive disclosure trust.
- Base recipe contracts also require `docs/ai/RECIPE.md` updates when extension points, invariants, or stable APIs change.

## Fast Triage Checklist

1. Run `agora project doctor --deep`.
2. Verify token route still uses `generateClientToken`.
3. Check `uid="0"` remap path.
4. Check `isReady` guard and hook ownership constraints.
5. Inspect connection issues panel for RTM/SAL/agent error signals.

## Frequent Regression Patterns

- Refactoring token route and accidentally removing RTM capability.
- Simplifying transcript list logic and unintentionally dropping interrupted turns.
- Moving toolkit init into mount-only effect and reintroducing StrictMode double-init.
- Replacing `useRef` RTC client storage with recreated client object per render.

## Symptom-to-File Debug Guide

| Symptom | First Files to Inspect |
| --- | --- |
| RTM login fails | `app/api/generate-agora-token/route.ts`, `components/LandingPage.tsx` |
| Agent starts but no transcript | `components/ConversationComponent.tsx`, `lib/conversation.ts` |
| Conversation hangs on end | `components/LandingPage.tsx`, `app/api/stop-conversation/route.ts` |
| Metrics panel empty | `components/ConversationComponent.tsx`, `components/QuickstartPipelineMetrics.tsx` |

## Sandbox and Local Dev Caveats

- `pnpm run dev` can fail in restricted environments due to port/process limits.
- Route contract checks are better suited for restricted CI/sandbox contexts.
- Some failures are environment-binding issues, not code regressions.

## Pre-merge Gotcha Checklist

- Confirm no manual `leave()` or `close()` lifecycle calls were introduced.
- Confirm transcript mapping still remaps sentinel local UID.
- Confirm token renewal still returns both RTC and RTM tokens.
- Confirm docs were updated when workflow/interface behavior changed.

## Incident Learning Notes

- Connection issue deduplication intentionally uses a small time window to avoid noisy cascades.
- Invite failures are intentionally non-fatal to allow UI fallback state visibility.
- Raw RTM fallback parsing exists because higher-level hooks may miss some signaling payloads in edge conditions.

## Related Deep Dives

- [conversation_lifecycle.md](L2/conversation_lifecycle.md) — Start/stop race and lifecycle ownership details.
- [transcript_pipeline.md](L2/transcript_pipeline.md) — Transcript edge cases and failure surfaces.
