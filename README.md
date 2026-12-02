# agora-gemini-mllm-nextjs

A Next.js voice agent demo for Gemini 4 Live (`gemini-4-live`) on Agora Conversational AI Engine. Talk to Ada, an Agora developer advocate, from your browser and see live transcripts.

The Gemini 3.8 version is on the [gemini-live-3.8](https://github.com/AgoraIO-Community/agora-gemini-mllm-nextjs/tree/gemini-live-3.8) branch.

## Prerequisites

- Node.js 22+ and [pnpm](https://pnpm.io/)
- An Agora project with an App ID and App Certificate ([Agora Console](https://console.agora.io/))
- A Google API key with access to Gemini 4 Live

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
- `/api/invite-agent` starts a `gemini-4-live` agent in that channel through the `agora-agents` SDK, and the agent greets you first.
- Transcripts, connection status and errors arrive over Agora RTM.
- `/api/stop-conversation` stops the agent.

The prompt, greeting and model settings are in `lib/agent-persona.ts` and `app/api/invite-agent/route.ts`.

## Models

Gemini 4 Live (`gemini-4-live`) is the default. `models/gemini-3.8-live` and `models/gemini-3.8-live-extended-thinking` also work: send them in the `model` field of `/api/invite-agent`. The default is `DEFAULT_MODEL` in `lib/gemini-4-live.ts`.

## Thinking level

The pre-call screen has an optional thinking level selector (low, medium or high). When unset, `thinking_level` is omitted and the model default applies. It applies to `gemini-4-live` and `models/gemini-3.8-live-extended-thinking`; `models/gemini-3.8-live` rejects it.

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
