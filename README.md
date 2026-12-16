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

- Gemini Live Duplex 1 (`models/gemini-live-duplex-1`), English only, the default and preselected.
- Gemini Live 1 (`models/gemini-live-1`).
- Gemini 4 Live (`gemini-4-live`).
- Gemini 3.8 Live (`models/gemini-3.8-live`).
- Gemini 3.8 Extended Thinking (`models/gemini-3.8-live-extended-thinking`).

The dropdown sends the choice in the `model` field of `/api/invite-agent`, and the call screen shows which model is running. The route reads the Gemini Live 1 and Live Duplex 1 IDs from the SDK constants (`GeminiLiveModels.Live1`, `GeminiLiveDuplexModels.LiveDuplex1`). Gemini Live Duplex 1 uses the SDK's separate `GeminiLiveDuplex` vendor (`gemini_duplex`) rather than `GeminiLive`.

Gemini Live Duplex 1 (`models/gemini-live-duplex-1`) is English (en-US) only, server VAD only, takes no conversation history or text input, and uses prebuilt voices only. The recipe sends none of those settings. The default is `DEFAULT_MODEL` in `lib/gemini-live-models.ts`.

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
