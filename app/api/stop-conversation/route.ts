import { NextResponse } from 'next/server';
import { AgoraClient, Area, createPreviewRoute, generateConvoAIToken, PreviewFeatures } from 'agora-agents';
import { StopConversationRequest } from '@/types/conversation';

function isAgentAlreadyStoppingOrStopped(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  const maybeErr = error as {
    statusCode?: number;
    body?: { detail?: string; reason?: string };
    message?: string;
  };

  const statusCode = maybeErr.statusCode;
  const reason = maybeErr.body?.reason?.toLowerCase();
  const detail = maybeErr.body?.detail?.toLowerCase() ?? maybeErr.message?.toLowerCase() ?? '';

  if (statusCode === 404) return true;
  if (reason === 'invalidrequest' && detail.includes('already in the process of shutting down')) {
    return true;
  }
  return false;
}

export async function POST(request: Request) {
  try {
    const body: StopConversationRequest = await request.json();
    const { agent_id } = body;

    if (!agent_id) {
      return NextResponse.json(
        { error: 'agent_id is required' },
        { status: 400 },
      );
    }

    const appId = process.env.NEXT_PUBLIC_AGORA_APP_ID;
    const appCertificate = process.env.NEXT_AGORA_APP_CERTIFICATE;
    if (!appId || !appCertificate) {
      throw new Error(
        'Missing Agora configuration. Set NEXT_PUBLIC_AGORA_APP_ID and NEXT_AGORA_APP_CERTIFICATE.',
      );
    }

    // A stateless stop must reach the same endpoint the agent was started on;
    // the SDK's createPreviewRoute supplies the host and header for the preview models (Gemini Live 1, Gemini Live Duplex 1 and Gemini 4 Live), and the standard client covers the 3.8 models.
    const client = new AgoraClient({
      area: Area.US,
      appId,
      appCertificate,
    });
    const route = createPreviewRoute(client, [PreviewFeatures.Gemini]);
    const token = generateConvoAIToken({
      appId,
      appCertificate,
      channelName: 'stop',
      uid: 0,
    });
    const stopRequest = { appid: appId, agentId: agent_id };
    const stopOptions = { headers: { Authorization: `agora token=${token}` } };
    try {
      try {
        await route.agents.stop(stopRequest, stopOptions);
      } catch (error) {
        // The stop request carries only the agent ID, not the model. An agent
        // started on a models/gemini-3.8-live* model lives on the standard
        // endpoint, so a 404 here means "try the standard client".
        if ((error as { statusCode?: number } | null)?.statusCode !== 404) throw error;
        await client.agents.stop(stopRequest, stopOptions);
      }
    } catch (error) {
      if (isAgentAlreadyStoppingOrStopped(error)) {
        // Treat stop as idempotent: agent is already exiting (or gone).
        return NextResponse.json({ success: true, state: 'already-stopping' });
      }
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error stopping conversation:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to stop conversation',
      },
      { status: 500 },
    );
  }
}
