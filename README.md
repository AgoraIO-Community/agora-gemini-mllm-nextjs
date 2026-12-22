# agora-gemini-mllm-nextjs

A Next.js voice agent demo for Gemini Live Duplex 1 (`models/gemini-live-duplex-1`) and other Gemini Live models on Agora Conversational AI Engine. Talk to Ada, an Agora developer advocate, from your browser and see live transcripts.

![Model dropdown and thinking-level slider](docs/images/quickstart.gif)

The original standalone Gemini 3.8 version is on the [gemini-live-3.8](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/gemini-live-3.8) branch.

## Prerequisites

- Node.js 22+ and [pnpm](https://pnpm.io/)
- An Agora project with an App ID and App Certificate ([Agora Console](https://console.agora.io/))
- A Google API key with access to the Gemini Live models

## Setup

```bash
git clone https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs.git
cd agora-gemini-mllm-nextjs
pnpm install
cp .env.local.example .env.local
pnpm dev
```

Fill in `.env.local` before starting, then open the Local URL Next.js prints.

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_AGORA_APP_ID` | Agora App ID |
| `NEXT_AGORA_APP_CERTIFICATE` | Agora App Certificate (server-side only) |
| `GOOGLE_API_KEY` | Google API key (server-side only) |

With the Agora CLI, `agora init <name> --recipe agora-gemini-mllm-nextjs` fills in the Agora values. Add `GOOGLE_API_KEY` yourself.

## How it works

- The browser joins an Agora RTC channel and gets its token from `/api/generate-agora-token`.
- `/api/invite-agent` starts an agent for the selected model (Gemini Live Duplex 1 by default) in that channel through the `agora-agents` SDK. The agent greets you first.
- Transcripts, connection status and errors arrive over Agora RTM.
- `/api/stop-conversation` stops the agent.

The prompt, greeting and model settings are in `lib/agent-persona.ts` and `app/api/invite-agent/route.ts`.

## Models

The pre-call screen has a model dropdown with five choices:

| Model | Model ID | SDK class | Thinking level | Notes |
|---|---|---|---|---|
| **Gemini Live Duplex 1** (default) | `models/gemini-live-duplex-1` | `GeminiLiveDuplex` | Optional | Full-duplex. English (en-US) only, server VAD only, no conversation history or text input, prebuilt voices only. |
| Gemini Live 1 | `models/gemini-live-1` | `GeminiLive` | Optional | |
| Gemini 4 Live | `gemini-4-live` | `GeminiLive` | Optional | |
| Gemini 3.8 Live | `models/gemini-3.8-live` | `GeminiLive` | Not supported | A thinking level returns 400. |
| Gemini 3.8 Extended Thinking | `models/gemini-3.8-live-extended-thinking` | `GeminiLive` | Optional | |

This recipe runs on the Agora Conversational AI **v3** platform (`https://agents.api.agora.io`) with `agora-agents` 3.0.0 or later. Every model starts as an ephemeral session, and the SDK adds `agora-feature: gemini` for Duplex 1, Live 1 and 4 Live. The v2 version is on the [`v2` branch](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/v2). The SDK also supports `gemini-4-live-translate` for speech translation; this demo is conversational and does not offer it.

The dropdown sends the choice in the `model` field of `/api/invite-agent`, and the call screen shows which model is running. The route reads the Gemini Live 1 and Live Duplex 1 IDs from the SDK constants (`GeminiLiveModels.Live1`, `GeminiLiveDuplexModels.LiveDuplex1`). Gemini Live Duplex 1 uses the SDK's separate `GeminiLiveDuplex` vendor (`gemini_duplex`) and the recipe sends none of the unsupported settings. The default is `DEFAULT_MODEL` in `lib/gemini-live-models.ts`.

A thinking level slider (Default, Low, Medium or High) shows for Gemini Live Duplex 1, Gemini Live 1, Gemini 4 Live and Gemini 3.8 Extended Thinking. It is hidden for Gemini 3.8 Live, which has no thinking level, and switching to it clears any level. When no level is set, `thinking_level` is omitted and the model default applies.

## Verify

```bash
pnpm run lint
pnpm run typecheck
pnpm run verify:api
pnpm run build
```

`pnpm run verify` runs these plus `pnpm run doctor`, which needs `.env.local`. `verify:api` mocks the session start and never calls Agora or Google.

With real credentials, `node --import tsx scripts/live-gemini-smoke.ts` starts a live agent, confirms it is running and stops it. This incurs usage.

## Deploy

Set the three environment variables above on your host. See [AGENTS.md](./AGENTS.md) and the [recipe contract](./docs/ai/RECIPE.md) for details. Licensed under [MIT](./LICENSE).
