import { NextRequest, NextResponse } from 'next/server';
import {
  Agent,
  AgoraClient,
  GeminiLive,
  GeminiLiveDuplex,
  GeminiLiveModels,
  GeminiThinkingLevels,
  V3ValidationError,
  type GeminiThinkingLevel,
} from 'agora-agents';
import { ClientStartRequest, AgentResponse } from '@/types/conversation';
import {
  DEFAULT_AGENT_UID,
  isChannelTooLong,
  isUidTooLarge,
  MAX_CHANNEL_BYTES,
  MAX_RTC_UID,
} from '@/lib/agora';
import { AGENT_GREETING, AGENT_INSTRUCTIONS } from '@/lib/agent-persona';
import {
  DEFAULT_MODEL,
  GEMINI_LIVE_1_MODEL,
  GEMINI_LIVE_DUPLEX_1_MODEL,
  GEMINI_4_LIVE_MODEL,
  GEMINI_38_LIVE_MODEL,
  GEMINI_38_LIVE_EXTENDED_THINKING_MODEL,
  SUPPORTED_MODELS,
  isSupportedModel,
  supportsThinkingLevel,
} from '@/lib/gemini-live-models';

function isSupportedThinkingLevel(value: unknown): value is GeminiThinkingLevel {
  return typeof value === 'string' && (GeminiThinkingLevels as readonly string[]).includes(value);
}

// agentUid identifies the AI in the RTC channel — must match the client default.
const agentUid = String(DEFAULT_AGENT_UID);

// Gemini Live Duplex 1 is the default. Gemini Live 1 (GeminiLiveModels.Live1),
// gemini-4-live, models/gemini-3.8-live and
// models/gemini-3.8-live-extended-thinking are also accepted through the
// request's `model` field. Duplex 1 uses the separate GeminiLiveDuplex vendor
// (vendor gemini_duplex, Interactions URL, server VAD, all set by the SDK).
// The other four use GeminiLive (vendor gemini; the SDK fills in the voice).
// Every model starts as an ephemeral v3 session, and the SDK adds the
// `agora-feature: gemini` header for the early access models (Duplex 1,
// Gemini Live 1, gemini-4-live). The route never sets a URL, voice, or header.
const SDK_MODELS = {
  [GEMINI_LIVE_1_MODEL]: GeminiLiveModels.Live1,
  [GEMINI_4_LIVE_MODEL]: GeminiLiveModels.Live4,
  [GEMINI_38_LIVE_MODEL]: GeminiLiveModels.Live38,
  [GEMINI_38_LIVE_EXTENDED_THINKING_MODEL]: GeminiLiveModels.Live38ExtendedThinking,
} as const;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export async function POST(request: NextRequest) {
  try {
    // --- 1. Parse request ---

    const body: ClientStartRequest = await request.json();
    const {
      requester_id,
      channel_name,
      model: selectedModel = DEFAULT_MODEL,
      thinking_level,
    } = body;

    // Validate required env vars on first request so misconfiguration surfaces
    // with a clear error message rather than a silent failure.
    const appId = requireEnv('NEXT_PUBLIC_AGORA_APP_ID');
    const appCertificate = requireEnv('NEXT_AGORA_APP_CERTIFICATE');

    if (!channel_name || !requester_id) {
      return NextResponse.json(
        { error: 'channel_name and requester_id are required' },
        { status: 400 },
      );
    }
    if (isChannelTooLong(channel_name)) {
      return NextResponse.json(
        { error: `channel_name must not exceed ${MAX_CHANNEL_BYTES} bytes` },
        { status: 400 },
      );
    }
    if (isUidTooLarge(requester_id)) {
      return NextResponse.json(
        { error: `requester_id must not exceed ${MAX_RTC_UID}` },
        { status: 400 },
      );
    }
    if (!isSupportedModel(selectedModel)) {
      return NextResponse.json(
        { error: `Unsupported model. Supported models: ${SUPPORTED_MODELS.join(', ')}` },
        { status: 400 },
      );
    }
    // Unset means "model default": the SDK omits mllm.params.thinking_level.
    if (thinking_level !== undefined && !isSupportedThinkingLevel(thinking_level)) {
      return NextResponse.json(
        { error: 'thinking_level must be low, medium, or high' },
        { status: 400 },
      );
    }

    if (thinking_level !== undefined && !supportsThinkingLevel(selectedModel)) {
      return NextResponse.json(
        { error: `thinking level is not supported by ${selectedModel}` },
        { status: 400 },
      );
    }

    // --- 2. Build and start the agent ---

    // AgoraClient authenticates API calls to the Agora Conversational AI service
    // at the global host, https://agents.api.agora.io.
    const client = new AgoraClient({ appId, appCertificate });

    // Pipeline: one Gemini Live MLLM (ASR + LLM + TTS). The persona is
    // agent-level in v3: `instructions` and `greeting` go to agent.instructions
    // and agent.greeting, so the agent speaks first on every model. The
    // optional thinking level goes to mllm.params.thinking_level (omitted when
    // unset). The route adds no language code, VAD override or failure
    // message, so Gemini Live Duplex 1 (English only, server VAD only, no text
    // input or history, prebuilt voices only) gets no setting it does not
    // support. v3 always delivers transcripts, state, metrics and errors over
    // RTM, so there are no parameters or advanced features to set.
    const agent = new Agent({
      client,
      // Persona (see lib/agent-persona.ts).
      instructions: AGENT_INSTRUCTIONS,
      greeting: AGENT_GREETING,
    }).withMllm(
      selectedModel === GEMINI_LIVE_DUPLEX_1_MODEL
        ? new GeminiLiveDuplex({
            apiKey: requireEnv('GOOGLE_API_KEY'),
            ...(thinking_level !== undefined && { thinkingLevel: thinking_level }),
          })
        : new GeminiLive({
            apiKey: requireEnv('GOOGLE_API_KEY'),
            model: SDK_MODELS[selectedModel],
            ...(thinking_level !== undefined && { thinkingLevel: thinking_level }),
            // MLLM has no ASR stage, so these flags are the only source of
            // transcript events for the browser transcript panel.
            transcribeAgent: true,
            transcribeUser: true,
          }),
    );

    // remoteUids restricts the agent to only process audio from this user
    const session = agent.createSession({
      channel: channel_name,
      agentUid,
      remoteUids: [requester_id],
      maxDuration: 3600, // hard stop after one hour (seconds)
      audioScenario: 'chorus', // web client → ultra-low-latency chorus profile
    });

    // start() returns the session ID, which the stop route needs.
    const sessionId = await session.start();

    return NextResponse.json({
      agent_id: sessionId,
      create_ts: Math.floor(Date.now() / 1000),
      state: session.status,
    } as AgentResponse);
  } catch (error) {
    // The SDK rejects invalid input before it sends a request.
    if (error instanceof V3ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('Error starting conversation:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to start conversation',
      },
      { status: 500 },
    );
  }
}
