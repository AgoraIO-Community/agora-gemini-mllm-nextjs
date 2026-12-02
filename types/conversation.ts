import type { RTMClient } from 'agora-rtm';
import type { Gemini4LiveModel, ThinkingLevel } from '@/lib/gemini-4-live';

export interface AgoraTokenData {
  token: string;
  uid: string;
  channel: string;
  agentId?: string;
}

export interface ClientStartRequest {
  requester_id: string;
  channel_name: string;
  /** Optional; the only accepted value is `gemini-4-live` (the default). */
  model?: Gemini4LiveModel;
  /** Sent as `mllm.params.thinking_level`; omitted when unset (model default). */
  thinking_level?: ThinkingLevel;
}

export interface StopConversationRequest {
  agent_id: string;
}

export interface AgentResponse {
  agent_id: string;
  create_ts: number;
  state: string;
}

export interface AgoraRenewalTokens {
  rtcToken: string;
  rtmToken: string;
}

export interface ConversationComponentProps {
  agoraData: AgoraTokenData;
  rtmClient: RTMClient;
  onTokenWillExpire: (uid: string) => Promise<AgoraRenewalTokens>;
  onEndConversation: () => void;
}
