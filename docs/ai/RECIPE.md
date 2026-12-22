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

# Gemini Live Voice Agent for Next.js

Recipe slug: `agora-gemini-mllm-nextjs`. Use this file to understand, run, adapt or rebuild the repo. The original standalone Gemini 3.8 version is on the [`gemini-live-3.8`](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/gemini-live-3.8) branch, and the 3.8 models are available here through the model picker and the `model` field.

## Goal

Build or run a Next.js app where a user talks to a voice agent in the browser. The agent is Ada, an Agora developer advocate, running on Agora Conversational AI Engine with Gemini Live Duplex 1 (`models/gemini-live-duplex-1`) by default. The agent speaks a greeting first, shows a live transcript and connection status, and reports latency metrics. Before the call the user picks a model (Gemini Live Duplex 1 by default, Gemini Live 1, Gemini 4 Live, Gemini 3.8 Live, or Gemini 3.8 Extended Thinking) and can optionally pick a thinking level (low, medium or high) for the models that support one.

## Stack and prerequisites

- Node.js 22 or newer (`engines.node` is `>=22`, `.nvmrc` is `24`) and pnpm.
- Next.js 16 (App Router), React 19, TypeScript.
- Agora SDKs: `agora-agents` `^3.0.0` (server, v3 platform; builds and starts the agent and signs the client token), `agora-agent-client-toolkit` `2.10.0`, `agora-agent-uikit` `1.1.0`, `agora-rtc-sdk-ng`, `agora-rtc-react`, `agora-rtm`, `agora-token`.
- An Agora project with an App ID and App Certificate, from [Agora Console](https://console.agora.io/).
- A Google API key with access to the Gemini Live models.

## Quick start

```bash
git clone https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs.git
cd agora-gemini-mllm-nextjs
pnpm install
cp .env.local.example .env.local
```

Set these in `.env.local`:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_AGORA_APP_ID` | Agora App ID |
| `NEXT_AGORA_APP_CERTIFICATE` | Agora App Certificate (server-side only) |
| `GOOGLE_API_KEY` | Google API key (server-side only) |

Then start the app and open the Local URL that Next.js prints (usually `http://localhost:3000`):

```bash
pnpm dev
```

Click start on the pre-call screen, allow the microphone, and talk to Ada. With the Agora CLI, `agora init <name> --recipe agora-gemini-mllm-nextjs` fills in the Agora values; add `GOOGLE_API_KEY` yourself.

## Architecture

1. The browser calls `GET /api/generate-agora-token` and gets `{ token, uid, channel }`. The token carries both RTC and RTM privileges.
2. The browser logs in to RTM and joins the RTC channel.
3. The browser calls `POST /api/invite-agent`. The server builds an agent with `agora-agents` and starts it in the channel with `uid` `123456`.
4. The agent joins, speaks the greeting, and hears only the requesting user. Audio flows over RTC.
5. Transcripts, agent state, latency metrics and errors arrive in the browser over RTM.
6. On hang-up the browser calls `POST /api/stop-conversation` and leaves the channel.

Key files:

- [`app/api/generate-agora-token/route.ts`](../../app/api/generate-agora-token/route.ts): RTC plus RTM token.
- [`app/api/invite-agent/route.ts`](../../app/api/invite-agent/route.ts): validates the request, builds and starts the agent.
- [`app/api/stop-conversation/route.ts`](../../app/api/stop-conversation/route.ts): stops the agent.
- [`lib/agent-persona.ts`](../../lib/agent-persona.ts): system prompt and greeting.
- [`lib/gemini-live-models.ts`](../../lib/gemini-live-models.ts): model IDs, default model and thinking levels, safe to import in client code.
- [`lib/agora.ts`](../../lib/agora.ts): `DEFAULT_AGENT_UID`, shared with the browser.
- [`lib/conversation.ts`](../../lib/conversation.ts): transcript normalization.
- [`types/conversation.ts`](../../types/conversation.ts): request and response types.
- [`components/LandingPage.tsx`](../../components/LandingPage.tsx): pre-call bootstrap and RTM client lifecycle.
- [`components/ConversationComponent.tsx`](../../components/ConversationComponent.tsx): in-call RTC and toolkit lifecycle.
- [`components/ModelSelect.tsx`](../../components/ModelSelect.tsx): pre-call model picker (custom dropdown listbox).
- [`components/ThinkingLevelChoice.tsx`](../../components/ThinkingLevelChoice.tsx): thinking level step slider, shown only for models that support one.
- [`components/QuickstartPipelineMetrics.tsx`](../../components/QuickstartPipelineMetrics.tsx): latency chips.

## How the agent is configured

`app/api/invite-agent/route.ts` builds the agent with one Gemini MLLM provider:

```ts
const client = new AgoraClient({ appId, appCertificate }); // https://agents.api.agora.io

const agent = new Agent({
  client,
  instructions: AGENT_INSTRUCTIONS, // agent.instructions
  greeting: AGENT_GREETING,         // agent.greeting, spoken first
}).withMllm(
  selectedModel === GEMINI_LIVE_DUPLEX_1_MODEL
    ? new GeminiLiveDuplex({
        // vendor gemini_duplex; the SDK adds the Interactions URL and server VAD
        apiKey: requireEnv('GOOGLE_API_KEY'),
        ...(thinking_level !== undefined && { thinkingLevel: thinking_level }),
      })
    : new GeminiLive({
        apiKey: requireEnv('GOOGLE_API_KEY'),
        model: SDK_MODELS[selectedModel],
        ...(thinking_level !== undefined && { thinkingLevel: thinking_level }),
        transcribeAgent: true,
        transcribeUser: true,
      }),
);

const session = agent.createSession({
  channel: channel_name,
  agentUid,
  remoteUids: [requester_id],
  maxDuration: 3600,       // seconds; replaces v2 expiresIn
  audioScenario: 'chorus', // transport.audio_scenario
});
const sessionId = await session.start(); // returned to the browser as agent_id
```

Every model starts as an ephemeral v3 session: `POST /v1/projects/{appid}/sessions/ephemeral` on `https://agents.api.agora.io`. The SDK adds `agora-feature: gemini` for the early access models (Duplex 1, `models/gemini-live-1`, `gemini-4-live`); the 3.8 models need no header. The body is `agent { instructions, greeting { mode: "text", text }, pipeline { mode: "realtime", mllm } }`, `transport { type: "rtc", channel, uid, subscribe_uids, token, audio_scenario: "chorus" }` and `lifecycle { max_duration_ms: 3600000 }`. For the `GeminiLive` models `mllm` is `{ vendor: "gemini", model, credential: { mode: "byok", fields: { api_key } }, params: { voice: "Puck", transcribe_agent, transcribe_user, thinking_level? } }`; for Duplex 1 it is `{ vendor: "gemini_duplex", model, url: "wss://generativelanguage.googleapis.com/v1beta/interactions/live", credential, params: { thinking_level? } }` with `pipeline.turn_detection { type: "server_vad" }`. No `asr`, `llm` or `tts`. v3 always delivers transcripts, state, metrics and errors over RTM, so there are no `parameters` or `advanced_features`.

- Model: `GeminiLiveDuplexModels.LiveDuplex1` (`models/gemini-live-duplex-1`, built with `GeminiLiveDuplex`) by default. The request's `model` field can also select `GeminiLiveModels.Live1` (`models/gemini-live-1`), `GeminiLiveModels.Live4` (`gemini-4-live`), `GeminiLiveModels.Live38` (`models/gemini-3.8-live`) or `GeminiLiveModels.Live38ExtendedThinking` (`models/gemini-3.8-live-extended-thinking`). The route maps the field to the SDK constant and sets no host or header. Read the Live 1 and Live Duplex 1 IDs from the SDK constants. Gemini Live Duplex 1 (`models/gemini-live-duplex-1`) is English (en-US) only, server VAD only, takes no conversation history or text input, and uses prebuilt voices only. The recipe sends none of those settings.
- Prompt and greeting: `AGENT_INSTRUCTIONS` and `AGENT_GREETING` from `lib/agent-persona.ts`, sent as `agent.instructions` and `agent.greeting` (agent-level in v3, for every model).
- Thinking level: optional `thinkingLevel` of `low`, `medium` or `high`, sent as `mllm.params.thinking_level`. It is omitted when unset and the model default applies. It is allowed for `models/gemini-live-1`, `models/gemini-live-duplex-1`, `gemini-4-live` and `models/gemini-3.8-live-extended-thinking`, and rejected for `models/gemini-3.8-live`.
- `transcribeAgent` and `transcribeUser` are the only source of transcript events for the UI.

API contract:

- `GET /api/generate-agora-token` takes optional `uid` and `channel` query parameters and returns `{ token, uid, channel }`. A random uid and channel name are generated when omitted.
- `POST /api/invite-agent` takes `{ requester_id, channel_name, model?, thinking_level? }` and returns `{ agent_id, create_ts, state }` (`agent_id` is the v3 session ID, `state` the SDK session status). `requester_id` and `channel_name` are required. `model` is optional and defaults to `models/gemini-live-duplex-1`; it may also be `models/gemini-live-1`, `gemini-4-live`, `models/gemini-3.8-live` or `models/gemini-3.8-live-extended-thinking`. Any other model returns `400` with a message listing the supported models. A `thinking_level` with `models/gemini-3.8-live` returns `400`. `thinking_level` must be `low`, `medium` or `high` when present. Invalid values, a channel over 64 bytes, a `requester_id` over 2147483647 and SDK validation errors (`V3ValidationError`) return `400`.
- `POST /api/stop-conversation` takes `{ agent_id }` and returns `{ success: true }`. It calls `client.sessions.stop` (`sessions/{id}:stop`, no feature header). A session that is already stopping or gone (404 `TaskNotFound`, 409 `TaskNotRunning`/`TaskConflict`) also returns success.

## Customize

- Persona and greeting: edit `AGENT_INSTRUCTIONS` and `AGENT_GREETING` in `lib/agent-persona.ts`. The expected text is pinned in `scripts/verify-api-contracts.ts`, so update it there too.
- Default model: change `DEFAULT_MODEL` in `lib/gemini-live-models.ts`; the picker starts on it and the route uses it when `model` is omitted. Keep it equal to the first `MODEL_OPTIONS` entry, which `verify:api` checks.
- Remove or reorder picker options: edit `MODEL_OPTIONS` (label and hint per option) in `lib/gemini-live-models.ts`. To offer a single model, leave one entry and drop `<ModelSelect>` from `components/QuickstartPreCallCard.tsx`. To add a model, extend `SUPPORTED_MODELS` and `MODEL_OPTIONS` there and `SDK_MODELS` in `app/api/invite-agent/route.ts`. Update `supportsThinkingLevel` if the new model has no thinking level.
- Default thinking level: the step slider (shown only when `supportsThinkingLevel(model)` is true) in `components/ThinkingLevelChoice.tsx` is optional, and unset means the model default. To force a level, pass `thinkingLevel` in the `GeminiLive` / `GeminiLiveDuplex` options in `app/api/invite-agent/route.ts`. Keep `THINKING_LEVELS` in `lib/gemini-live-models.ts` matching the SDK's `GeminiThinkingLevels`.
- Voice: the SDK default is `Puck`. To change it, pass a `voice` option to `GeminiLive` in `app/api/invite-agent/route.ts` and update the voice assertion in `scripts/verify-api-contracts.ts`.
- Port: `pnpm dev` uses port 3000 and moves to a free port if it is taken. `pnpm start` runs `scripts/start-standalone.mjs`, which reads `PORT` or its first argument.
- UI: edit the components in `components/`, for example `QuickstartPreCallCard.tsx`, `QuickstartConversationLayout.tsx`, `QuickstartTranscriptPanel.tsx` and `QuickstartPipelineMetrics.tsx`.
- New routes: add them under `app/api` and put shared types in `types/conversation.ts`.

## Verify

```bash
pnpm run lint
pnpm run typecheck
pnpm run verify:api
pnpm run build
```

These need no live credentials. `verify:api` mocks the session start and checks request validation, RTC limits, the picker options, what the client sends for each model, the ephemeral start and feature header, the thinking level, the SDK default voice, the client token's RTC + RTM services, and the stop route. It never calls Agora or Google.

`pnpm run verify` runs `pnpm run doctor` and then the four commands above. `doctor` checks the Node version, pnpm, and that `.env.local` has all three values.

For a live check, run `node --import tsx scripts/live-gemini-smoke.ts` with real credentials. It starts a real agent, confirms it is running and stops it. This incurs usage.

Success: all commands exit 0. In the browser, the agent speaks its greeting, your speech appears in the transcript, and latency chips appear during the call.

## Gotchas

- Do not set the endpoint, URL or headers by hand. The SDK starts an ephemeral session and adds `agora-feature: gemini` from the model name. Stop by session ID with `client.sessions.stop`; it needs no feature header, for any model.
- `agora-agents` 3.0.0 drops `thinking_level` for plain `models/gemini-3.8-live`; the route rejects one with a `400` instead.
- `GOOGLE_API_KEY` is required. The invite route throws without it, and `doctor` fails.
- Missing Agora variables make the token, invite and stop routes return `500`.
- The invite route accepts `models/gemini-live-1`, `models/gemini-live-duplex-1`, `gemini-4-live`, `models/gemini-3.8-live` and `models/gemini-3.8-live-extended-thinking`; any other `model` returns `400`. A thinking level is rejected for `models/gemini-3.8-live`. Thinking levels other than `low`, `medium` or `high` return `400`.
- The picker hides the thinking-level step slider for `models/gemini-3.8-live` and clears the level when the user switches to it. Build the request fields with `buildModelRequestFields`, because the route returns `400` for a level on plain 3.8.
- v3 always delivers transcripts, state, metrics and errors over RTM; there are no `parameters` or `advanced_features` to set.
- Put the persona on the `Agent` (`instructions`, `greeting`). In v3 the MLLM vendors take no `instructions` or `greetingMessage`.
- Keep `generateClientToken` (RTC + RTM). An RTC-only token breaks RTM login and transcripts.
- Keep the `isReady` guard in `ConversationComponent.tsx` for StrictMode, and do not call `client.leave()` or close the microphone track by hand. The hooks own those.
- Keep the `uid="0"` remap and `INTERRUPTED` turns in the transcript list. Otherwise user turns render as agent turns or the panel does not open.
- `DEFAULT_AGENT_UID` must match between the invite route and the browser.
- `lib/gemini-live-models.ts` must not import `agora-agents`, which is server-only.

## Related docs

- [L0 repo card](L0_repo_card.md)
- [Setup](L1/01_setup.md)
- [Architecture](L1/02_architecture.md)
- [Code map](L1/03_code_map.md)
- [Conventions](L1/04_conventions.md)
- [Workflows](L1/05_workflows.md)
- [Interfaces](L1/06_interfaces.md)
- [Gotchas](L1/07_gotchas.md)
- [Security](L1/08_security.md)
- [Invite agent config](L1/L2/invite_agent_config.md)
- [From-scratch bootstrap](L1/L2/from_scratch_bootstrap.md)
- [Token model](L1/L2/token_model.md)
- [Transcript pipeline](L1/L2/transcript_pipeline.md)
