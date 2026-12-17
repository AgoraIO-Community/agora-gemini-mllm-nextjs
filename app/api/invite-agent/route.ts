import { NextRequest, NextResponse } from 'next/server';
import {
  Agent,
  Area,
  AgoraClient,
  GeminiLive,
  GeminiLiveDuplex,
  GeminiLiveModels,
  GeminiThinkingLevels,
  type GeminiThinkingLevel,
} from 'agora-agents';
import { ClientStartRequest, AgentResponse } from '@/types/conversation';
import { DEFAULT_AGENT_UID } from '@/lib/agora';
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
// The other four follow the GA Gemini MLLM path: the SDK
// sends the same body shape (advanced_features.enable_mllm, never mllm.enable,
// which suppresses RTM message.metrics; default URL and voice, default audio
// scenario) and picks the endpoint from the model name alone. The route never
// sets a URL, voice, or header itself.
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

    // AgentSession detects the Gemini model and selects the
    // correct endpoint automatically.
    // area: change to Area.EU or Area.AP for European or Asia-Pacific deployments.
    const client = new AgoraClient({
      area: Area.US,
      appId,
      appCertificate,
    });

    // Pipeline: one Gemini Live MLLM (ASR + LLM + TTS).
    // The request is the SDK's GA Gemini MLLM body plus RTM, the metrics and
    // error parameters, the transcribe flags, a
    // system prompt (`mllm.params.instructions`), a greeting
    // (`mllm.greeting_message`), so the agent speaks first, and the optional
    // thinking level (`mllm.params.thinking_level`, omitted when unset). The
    // route adds no language code, VAD override, idle timeout, or failure
    // message, so Gemini Live Duplex 1 (English only, server VAD only, no text
    // input or history, prebuilt voices only) gets no setting it does not support. The persona goes on the vendor: agent-level `instructions`
    // applies only to the cascading pipeline.
    const agent = new Agent({
      client,
      // Same as the original recipe: RTM carries transcripts (Agora toolkit),
      // state, latency metrics, and errors to the browser.
      parameters: {
        data_channel: 'rtm',
        enable_error_message: true, // emits AGENT_ERROR payloads
        enable_metrics: true, // emits AGENT_METRICS latency payloads
      },
    })
      .withAdvancedFeatures({ enable_rtm: true })
      .withMllm(
        selectedModel === GEMINI_LIVE_DUPLEX_1_MODEL
          ? new GeminiLiveDuplex({
              apiKey: requireEnv('GOOGLE_API_KEY'),
              instructions: AGENT_INSTRUCTIONS,
              greetingMessage: AGENT_GREETING,
              ...(thinking_level !== undefined && { thinkingLevel: thinking_level }),
            })
          : new GeminiLive({
            apiKey: requireEnv('GOOGLE_API_KEY'),
            model: SDK_MODELS[selectedModel],
            // Persona (see lib/agent-persona.ts).
            instructions: AGENT_INSTRUCTIONS,
            greetingMessage: AGENT_GREETING,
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
    });

    const agentId = await session.start();

    return NextResponse.json({
      agent_id: agentId,
      create_ts: Math.floor(Date.now() / 1000),
      state: 'RUNNING',
    } as AgentResponse);
  } catch (error) {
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
