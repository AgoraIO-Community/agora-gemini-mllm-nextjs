# agora-gemini-mllm-nextjs — Gemini 4 Live Next.js quickstart

A browser voice quickstart for Gemini 4 Live (`gemini-4-live`) on Agora Conversational AI Engine: talk to a voice agent in your browser, with live transcripts and an optional thinking level. One `GeminiLive` provider handles audio input and output end to end; there is no separate STT, LLM, or TTS stage.

> Looking for the Gemini 3.8 Live version? It's on the [gemini-live-3.8](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/gemini-live-3.8) branch.

This repo tracks the latest Gemini Live MLLM model, so its name stays the same as new Gemini Live models are released. `main` currently targets Gemini 4 Live.

> **Live translation** has its own quickstart: [`agora-gemini-4-live-translate-nextjs`](https://github.com/AgoraIO-Community/agora-gemini-4-live-translate-nextjs). This repo is conversational only.

## What the demo does

Open the page, pick an optional thinking level, and start a voice conversation with Ada, an Agora developer advocate. The browser joins an Agora RTC channel, the Next.js server starts a Gemini 4 Live agent in that channel, and the agent greets you first. Live transcripts, connection status, and errors arrive over Agora RTM. Stop the conversation from the UI to shut the agent down.

## Model

`gemini-4-live`: voice chat as Ada, an Agora developer advocate; the agent greets you first. An optional `thinking_level` (`low`, `medium`, `high`) chooses how much the model reasons before it answers. Leave it unset to use the model default.

The route uses `GeminiLiveModels.Live4` from the SDK. The pre-call UI shows a thinking-level selector (Default, Low, Medium, High); the route passes it to the SDK's `thinkingLevel` option, sent as `mllm.params.thinking_level` and omitted when unset. The model follows the SDK's GA Gemini MLLM path: the SDK sends the same body as `models/gemini-3.8-live` (`advanced_features.enable_mllm`, never `mllm.enable`, the default URL `https://generativelanguage.googleapis.com`, the default `Puck` voice, the default audio scenario, and the Google credential as `mllm.api_key`) and picks the endpoint from the model name alone. The demo never sets URLs, voices, or headers itself.

## Request contract

`POST /api/invite-agent`:

```json
{ "requester_id": "1234", "channel_name": "ai-conversation-...", "model": "gemini-4-live", "thinking_level": "high" }
```

- `model` is optional and defaults to `gemini-4-live`; any other value returns `400`.
- `thinking_level` is optional; it must be `low`, `medium`, or `high`, otherwise the route returns `400`. Omit it for the model default.

## Requirements

- Node.js 22+ and [pnpm](https://pnpm.io/).
- An Agora project with an App ID and App Certificate ([Agora Console](https://console.agora.io/)).
- A Google API key with access to the Gemini 4 Live model.

## Run locally

```bash
git clone https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs.git
cd agora-gemini-mllm-nextjs
pnpm install
cp .env.local.example .env.local
# Fill NEXT_PUBLIC_AGORA_APP_ID, NEXT_AGORA_APP_CERTIFICATE, and GOOGLE_API_KEY in .env.local.
pnpm dev
```

Open the Local URL Next.js prints. `.env.local.example` lists every variable the app reads:

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_AGORA_APP_ID` | yes | Agora App ID |
| `NEXT_AGORA_APP_CERTIFICATE` | yes | Server-side only |
| `GOOGLE_API_KEY` | yes | Server-side only |
| `NEXT_LLM_API_KEY`, `NEXT_LLM_URL` | no | Only for the optional `/api/chat/completions` custom LLM route, which this demo does not use |

With the Agora CLI, `agora init <name> --recipe agora-gemini-mllm-nextjs` writes the Agora values for you; add `GOOGLE_API_KEY` yourself.

## Dependency notes

- `agora-agents` is pinned to the published release `2.16.0`.
- `agora-token` is pinned to `2.0.6` in `package.json` and through `overrides` in `pnpm-workspace.yaml`. `agora-agents` 2.16.0 with `agora-token` 2.0.7 issues Conversational AI tokens that expire after 1 second, so the agent drops almost immediately. Remove the pin and the override once you use `agora-agents` 2.16.1 or newer.

### Request shape

`/api/invite-agent` sends the SDK's Gemini MLLM `/join` body; the SDK chooses the endpoint and headers. `asr`, `llm`, and `tts` never appear.

- `properties`: `advanced_features: { enable_mllm: true, enable_rtm: true }`, `agent_rtc_uid`, `channel`, `mllm`, `parameters: { audio_scenario: "default", data_channel: "rtm", enable_metrics: true, enable_error_message: true }`, `remote_rtc_uids`, `token`.
- `mllm`: `vendor: "gemini"`, `url: "https://generativelanguage.googleapis.com"`, `api_key`, `params`, `greeting_message`.
- `mllm.params`: `model`, `voice: "Puck"`, `transcribe_agent`, `transcribe_user`, `instructions` (the system prompt) and, when selected, `thinking_level`.

`advanced_features.enable_mllm`, the URL, the voice, and `audio_scenario` are SDK defaults, identical to a `models/gemini-3.8-live` session. On top of them the recipe adds what the original recipe's panels need: RTM (`enable_rtm` and `data_channel`), the two `transcribe_*` flags, and `enable_metrics` and `enable_error_message`, plus the greeting, system prompt, and optional thinking level. There is no language code, VAD override, idle timeout, or failure message. `enable_metrics` and `enable_error_message` feed the latency chips and error panel. `pnpm run verify:api` asserts the exact key sets. There is no `mllm.enable`: when it is in the body, alone or alongside `enable_mllm`, RTM `message.metrics` never arrive (observed on every endpoint), so the SDK never sends it.

### Greeting and prompt

`gemini-4-live` gets a short persona from `lib/agent-persona.ts`, set through the SDK's typed `GeminiLive` options:

- `greetingMessage` -> `mllm.greeting_message`: `"Hi there! I'm Ada, your virtual assistant from Agora. How can I help?"` The agent says it as soon as it joins, before you speak, and it is the first agent turn in the transcript.
- `instructions` -> `mllm.params.instructions`: the Ada developer-advocate system prompt (one or two sentence replies, no invented Agora facts).

Edit the two constants in `lib/agent-persona.ts` to change them; `verify:api` pins the text, which is shared with the Go and Python versions of this recipe.

Model mapping and session settings live in `app/api/invite-agent/route.ts`; client-safe model and thinking-level constants live in `lib/gemini-4-live.ts`.

## Verify

```bash
pnpm run lint
pnpm run typecheck
pnpm run verify:api
pnpm run build
```

`pnpm run verify` runs all of these plus `pnpm run doctor`, which needs every value in `.env.local`. `verify:api` mocks the session start; it never calls Agora or Google.

With valid credentials, `node --import tsx scripts/live-gemini-smoke.ts` starts a real `gemini-4-live` agent (default and `thinking_level: high`), confirms `RUNNING`, and stops it. This incurs usage.

## Deploy

Set `NEXT_PUBLIC_AGORA_APP_ID`, server-only `NEXT_AGORA_APP_CERTIFICATE`, and server-only `GOOGLE_API_KEY`.

See [AGENTS.md](./AGENTS.md) and the [recipe contract](./docs/ai/RECIPE.md) for the request flow and extension points. Licensed under [MIT](./LICENSE).
