# Gemini Live Invite Config

Read this when changing the Next.js demo's voice model, thinking level, or invite flow.

`app/api/invite-agent/route.ts` accepts `{ requester_id, channel_name, model?,
thinking_level? }` and reads only `NEXT_PUBLIC_AGORA_APP_ID`,
`NEXT_AGORA_APP_CERTIFICATE`, and `GOOGLE_API_KEY` from `.env.local`. It
constructs `AgoraClient` and an `Agent` with one `GeminiLive` provider. There is
no separate STT, LLM, or TTS stage.

The request model is `models/gemini-live-duplex-1` (Gemini Live Duplex 1, the default), `models/gemini-live-1`
(Gemini Live 1), `gemini-4-live`, `models/gemini-3.8-live` or
`models/gemini-3.8-live-extended-thinking`, mapped to `GeminiLiveDuplexModels.LiveDuplex1` /
`GeminiLiveModels.Live1` / `Live4` / `Live38` / `Live38ExtendedThinking`. Gemini Live Duplex 1 is not a `GeminiLive` model: the route builds it with the SDK's `GeminiLiveDuplex` class (`GeminiLiveDuplexModels.LiveDuplex1`, vendor `gemini_duplex`), which sets the model ID, the Interactions URL and `turn_detection: { mode: "server_vad" }` itself. Other values return `400`, and a thinking
level is rejected for plain 3.8. It follows the SDK's GA Gemini MLLM path: the SDK supplies
`advanced_features.enable_mllm` (never `mllm.enable`), the URL
(`https://generativelanguage.googleapis.com`), the `Puck` voice, the default
`audio_scenario`, and picks the endpoint from the
model name; the route sets none of them.

- The agent gets the persona from
  `lib/agent-persona.ts` through typed `GeminiLive` options: `greetingMessage`
  (`mllm.greeting_message`, spoken first) and `instructions`
  (`mllm.params.instructions`, the system prompt). No language codes. An optional
  `thinking_level` (`low`, `medium`, `high`) goes to the SDK's `thinkingLevel`
  (`mllm.params.thinking_level`); it is omitted when unset.
- Gemini Live Duplex 1 is English only, server VAD only, with no history or text
  input and prebuilt voices only, so the route sends no setting it does not support
  for it. `greetingMessage` is sent for every model.
- Any other `model` or an unknown thinking level returns `400`.

The route uses `DEFAULT_AGENT_UID`, shared with the browser client. It sends
the SDK's GA Gemini MLLM `/join` body, identical for the `GeminiLive` models
apart from the model. For `models/gemini-live-duplex-1` (vendor `gemini_duplex`) `mllm.url` is the Interactions URL
(`wss://generativelanguage.googleapis.com/v1beta/interactions/live`), `mllm.turn_detection` is `{ mode: "server_vad" }`, and `params` holds only `model`, `instructions` and `thinking_level` when selected (no `voice` or `transcribe_*`):

- `properties`: `advanced_features` `{ enable_mllm: true, enable_rtm: true }`,
  `agent_rtc_uid`, `channel`, `mllm`, `parameters` `{ audio_scenario: "default", data_channel: "rtm", enable_metrics: true, enable_error_message: true }`,
  `remote_rtc_uids`, `token`. No `asr`, `llm`, or `tts`.
- `mllm`: `vendor`, `url`, `api_key`, `params`, and `greeting_message`.
  `params`: `model`, `voice`, `transcribe_agent`, `transcribe_user`,
  `instructions`, and `thinking_level` when selected.
- Recipe additions (same as the original recipe): RTM
  (`enable_rtm`, `data_channel`), the `transcribe_*` flags, and
  `enable_metrics`/`enable_error_message` for the latency chips and error panel,
  and the greeting, prompt, and optional thinking level.
  Removed: `idle_timeout`, `enable_string_uid`,
  `language_codes`, `turn_detection`, `failure_message`, `enable_tools`.
  `audio_scenario` and `enable_mllm` are SDK defaults, not recipe additions.
- No `mllm.enable`. When it is in the body, alone or alongside `enable_mllm`,
  RTM `message.metrics` never arrive (observed on every endpoint), so the latency chips stay empty. The SDK never sends it.

The session binds to the
requester's RTC channel; `/api/stop-conversation` stops it by agent ID through
`createPreviewRoute(client, [PreviewFeatures.Gemini])`.

Verify the request shape with `pnpm run verify:api`.
With credentials, `node --import tsx
scripts/live-gemini-smoke.ts` starts agents for each supported model, checks `RUNNING`,
and stops it.
