# Gemini Live Invite Config

Read this when changing the Next.js demo's voice model, thinking level, or invite flow.

`app/api/invite-agent/route.ts` accepts `{ requester_id, channel_name, model?,
thinking_level? }` and reads only `NEXT_PUBLIC_AGORA_APP_ID`,
`NEXT_AGORA_APP_CERTIFICATE`, and `GOOGLE_API_KEY` from `.env.local`. It
constructs `AgoraClient` and an `Agent` with one Gemini MLLM provider (`GeminiLive` or `GeminiLiveDuplex`). There is
no separate STT, LLM, or TTS stage.

The request model is `models/gemini-live-duplex-1` (Gemini Live Duplex 1, the default), `models/gemini-live-1`
(Gemini Live 1), `gemini-4-live`, `models/gemini-3.8-live` or
`models/gemini-3.8-live-extended-thinking`, mapped to `GeminiLiveDuplexModels.LiveDuplex1` /
`GeminiLiveModels.Live1` / `Live4` / `Live38` / `Live38ExtendedThinking`. Gemini Live Duplex 1 is not a `GeminiLive` model: the route builds it with the SDK's `GeminiLiveDuplex` class (`GeminiLiveDuplexModels.LiveDuplex1`, vendor `gemini_duplex`), which sets the model ID, the Interactions URL and `turn_detection: { mode: "server_vad" }` itself. Other values return `400`, and a thinking
level is rejected for plain 3.8. The SDK supplies the `Puck` voice (`GeminiLive`) or the
Interactions URL and server VAD (`GeminiLiveDuplex`); the route sets no URL, voice or header.

- The agent gets the persona from `lib/agent-persona.ts` on the `Agent`:
  `instructions` (`agent.instructions`, the system prompt) and `greeting`
  (`agent.greeting`, spoken first, for every model including Duplex 1). No
  language codes. An optional `thinking_level` (`low`, `medium`, `high`) goes to
  the SDK's `thinkingLevel` (`mllm.params.thinking_level`); it is omitted when unset.
- Gemini Live Duplex 1 is English only, server VAD only, with no history or text
  input and prebuilt voices only, so the route sends no setting it does not support.
- Any other `model`, an unknown thinking level, a channel over 64 bytes or a
  `requester_id` over 2147483647 returns `400`.

The route uses `DEFAULT_AGENT_UID`, shared with the browser client.
Every model starts as an ephemeral v3 session: `POST /v1/projects/{appid}/sessions/ephemeral` on `https://agents.api.agora.io`. The SDK adds `agora-feature: gemini` for the early access models (Duplex 1, `models/gemini-live-1`, `gemini-4-live`); the 3.8 models need no header. The body is `agent { instructions, greeting { mode: "text", text }, pipeline { mode: "realtime", mllm } }`, `transport { type: "rtc", channel, uid, subscribe_uids, token, audio_scenario: "chorus" }` and `lifecycle { max_duration_ms: 3600000 }`. For the `GeminiLive` models `mllm` is `{ vendor: "gemini", model, credential: { mode: "byok", fields: { api_key } }, params: { voice: "Puck", transcribe_agent, transcribe_user, thinking_level? } }`; for Duplex 1 it is `{ vendor: "gemini_duplex", model, url: "wss://generativelanguage.googleapis.com/v1beta/interactions/live", credential, params: { thinking_level? } }` with `pipeline.turn_detection { type: "server_vad" }`. No `asr`, `llm` or `tts`. v3 always delivers transcripts, state, metrics and errors over RTM, so there are no `parameters` or `advanced_features`.

Session options: `maxDuration: 3600` (seconds, `lifecycle.max_duration_ms`) and
`audioScenario: 'chorus'`. `/api/stop-conversation` stops the session by ID with
`client.sessions.stop` (no feature header); 404 and 409 `TaskNotRunning` count as
already stopped.

Verify the request shape with `pnpm run verify:api`.
With credentials, `node --import tsx
scripts/live-gemini-smoke.ts` starts agents for each supported model, checks the session is `running`
(`client.sessions.get`), and stops it.
