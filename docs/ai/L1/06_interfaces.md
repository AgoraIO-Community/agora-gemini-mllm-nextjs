# 06 Interfaces

> Contracts at repo boundaries: API routes, env vars, runtime events, and shared TypeScript payloads.

## HTTP Route Contracts

### `GET /api/generate-agora-token`

Query params:

- `uid` optional; invalid/zero resolves to random RTM-safe UID.
- `channel` optional; defaults to generated `ai-conversation-<ts>-<rand>`.

Success response:

```json
{ "token": "...", "uid": "1234", "channel": "ai-conversation-..." }
```

Failure response: `{ "error": string, "details"?: string }` with `500`.

### `POST /api/invite-agent`

Body (`ClientStartRequest`):

```json
{ "requester_id": "1234", "channel_name": "ai-conversation-...", "model": "models/gemini-live-duplex-1", "thinking_level": "high" }
```

Success (`AgentResponse`):

```json
{ "agent_id": "...", "create_ts": 1710000000, "state": "RUNNING" }
```

`model` is optional and defaults to `models/gemini-live-duplex-1` (Gemini Live Duplex 1). It may also be `models/gemini-live-1`, `gemini-4-live`, `models/gemini-3.8-live` or `models/gemini-3.8-live-extended-thinking`; anything else returns `400`. `thinking_level` is rejected for `models/gemini-3.8-live`.
`thinking_level` (`low`, `medium`, `high`) is optional; when omitted, no
`thinking_level` is sent (model default). The SDK routes the model to the
correct endpoint automatically. Validation failures return `400`;
server failures return `500`.

### `POST /api/stop-conversation`

Body (`StopConversationRequest`): `{ "agent_id": "..." }`.

Responses:

- `{ "success": true }`
- `{ "success": true, "state": "already-stopping" }` for idempotent stop state
- `{ "error": string }` on failure

## Event/Data Interfaces

- RTM transcript, state, metrics, and error events consumed through the `AgoraVoiceAI` event emitter. The request sets `enable_metrics` and `enable_error_message`; metrics arrive only because the body enables MLLM with `advanced_features.enable_mllm` and has no `mllm.enable`.
- Raw RTM `message` event parsed as fallback for `message.error` and `message.sal_status` payloads.
- `AGENT_METRICS` payloads displayed by `QuickstartPipelineMetrics`.

## Environment Contract

Required:

- `NEXT_PUBLIC_AGORA_APP_ID`
- `NEXT_AGORA_APP_CERTIFICATE`

Optional and behavior-affecting:

- `GOOGLE_API_KEY` (required for Gemini MLLM)

The agent UID is a constant in the demo. The route sends the greeting
(`mllm.greeting_message`) and system prompt (`mllm.params.instructions`) from `lib/agent-persona.ts`.
The model and thinking level are selected in the pre-call UI. The client builds the `model` and `thinking_level` fields with `buildModelRequestFields` in `lib/gemini-live-models.ts`, which drops the level for `models/gemini-3.8-live`.

## Test Coverage for Interfaces

- `scripts/verify-api-contracts.ts` asserts token generation, input validation, env failures, SSE framing cases, and the exact `/join` key sets per thinking level, the shared greeting/prompt text (SDK-selected host and headers, no `asr`/`llm`/`tts`). It also checks the dropdown options and that the client sends each model and never sends a thinking level for plain 3.8.

## Shared Client-Side Interfaces

From `types/conversation.ts` (high-use):

- `AgoraTokenData`: token bootstrap payload consumed by `LandingPage`.
- `AgoraRenewalTokens`: renewal callback result (`rtcToken`, `rtmToken`).
- `ConversationComponentProps`: runtime dependencies for in-call component.

## Interface Invariants

- Token payload must always include `token`, `uid`, `channel`.
- Invite route requires both `requester_id` and `channel_name`.
- Stop route requires `agent_id`; missing should never be tolerated silently.
- Token route should always return UID as string for downstream compatibility.

## Event Interface Notes

- Metrics stream entries are append-only in component state, capped to recent window.
- Connection issue records carry `source`, `agentUserId`, code/message, timestamp.
- SAL and signaling fallback payloads are parsed defensively because message schema can vary.

## Backward Compatibility Guidance

- If route response shape changes, update both client consumers and contract tests in same change.
- If adding fields, keep existing fields stable to avoid quickstart consumer breakage.
- Reflect interface changes in README and L1 docs to keep sample copyable.

## Related Deep Dives

- [conversation_lifecycle.md](L2/conversation_lifecycle.md) — How route contracts are used in sequence.
- [transcript_pipeline.md](L2/transcript_pipeline.md) — Event-level contract mapping.
