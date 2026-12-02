import { NextRequest, NextResponse } from 'next/server';
import {
  Agent,
  Area,
  AgoraClient,
  GeminiLive,
  GeminiLiveModels,
  GeminiThinkingLevels,
  type GeminiThinkingLevel,
} from 'agora-agents';
import { ClientStartRequest, AgentResponse } from '@/types/conversation';
import { DEFAULT_AGENT_UID } from '@/lib/agora';
import { AGENT_GREETING, AGENT_INSTRUCTIONS } from '@/lib/agent-persona';
import { GEMINI_4_LIVE_MODEL } from '@/lib/gemini-4-live';

function isSupportedThinkingLevel(value: unknown): value is GeminiThinkingLevel {
  return typeof value === 'string' && (GeminiThinkingLevels as readonly string[]).includes(value);
}

// agentUid identifies the AI in the RTC channel — must match the client default.
const agentUid = String(DEFAULT_AGENT_UID);

// This demo runs gemini-4-live only (live translation has its own quickstart:
// agora-gemini-4-live-translate-nextjs). The model follows the GA Gemini MLLM
// path: the SDK sends the same body as models/gemini-3.8-live
// (advanced_features.enable_mllm, never mllm.enable, which suppresses RTM
// message.metrics; default URL and voice, default audio scenario) and picks the endpoint
// from the model name alone. The route never sets a
// URL, voice, or header itself.
const MODEL = GeminiLiveModels.Live4;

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
      model: selectedModel = GEMINI_4_LIVE_MODEL,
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
    if (selectedModel !== GEMINI_4_LIVE_MODEL) {
      return NextResponse.json({ error: 'Invalid model' }, { status: 400 });
    }
    // Unset means "model default": the SDK omits mllm.params.thinking_level.
    if (thinking_level !== undefined && !isSupportedThinkingLevel(thinking_level)) {
      return NextResponse.json(
        { error: 'thinking_level must be low, medium, or high' },
        { status: 400 },
      );
    }

    // --- 2. Build and start the agent ---

    // AgentSession detects the Gemini 4 Live model and selects the
    // correct endpoint automatically.
    // area: change to Area.EU or Area.AP for European or Asia-Pacific deployments.
    const client = new AgoraClient({
      area: Area.US,
      appId,
      appCertificate,
    });

    // Pipeline: one Gemini 4 Live MLLM (ASR + LLM + TTS).
    // The request is the SDK's GA Gemini MLLM body plus RTM, the metrics and
    // error parameters, the transcribe flags, a
    // system prompt (`mllm.params.instructions`), a greeting
    // (`mllm.greeting_message`), so the agent speaks first, and the optional
    // thinking level (`mllm.params.thinking_level`, omitted when unset). The
    // route adds no language code, VAD override, idle timeout, or failure
    // message. The persona goes on the vendor: agent-level `instructions`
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
        new GeminiLive({
          apiKey: requireEnv('GOOGLE_API_KEY'),
          model: MODEL,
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
