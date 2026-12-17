import { GeminiLiveDuplexModels, GeminiLiveModels, GeminiThinkingLevels } from 'agora-agents';
import {
  DEFAULT_MODEL,
  GEMINI_LIVE_1_MODEL,
  GEMINI_LIVE_DUPLEX_1_MODEL,
  GEMINI_4_LIVE_MODEL,
  GEMINI_38_LIVE_MODEL,
  GEMINI_38_LIVE_EXTENDED_THINKING_MODEL,
  MODEL_OPTIONS,
  SUPPORTED_MODELS,
  THINKING_LEVELS,
  buildModelRequestFields,
  modelLabel,
  resolveThinkingLevel,
  supportsThinkingLevel,
} from '../lib/gemini-live-models';
import { AGENT_GREETING, AGENT_INSTRUCTIONS } from '../lib/agent-persona';
import { RtcTokenBuilder } from 'agora-token';
import { NextRequest } from 'next/server';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function getJson(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

process.env.NEXT_PUBLIC_AGORA_APP_ID = '0123456789abcdef0123456789abcdef';
process.env.NEXT_AGORA_APP_CERTIFICATE = 'fedcba9876543210fedcba9876543210';
process.env.GOOGLE_API_KEY = 'fake-google-key';

async function verifyGenerateAgoraTokenRoute() {
  const { GET: generateAgoraToken } =
    await import('../app/api/generate-agora-token/route');
  const originalBuildTokenWithRtm = RtcTokenBuilder.buildTokenWithRtm;
  let tokenBuilderArgs: unknown[] | null = null;

  RtcTokenBuilder.buildTokenWithRtm = ((...args: unknown[]) => {
    tokenBuilderArgs = args;
    return 'mock-rtc-rtm-token';
  }) as typeof RtcTokenBuilder.buildTokenWithRtm;

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/generate-agora-token?uid=4321&channel=test-channel',
    );
    const response = await generateAgoraToken(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'GET /api/generate-agora-token should return 200',
    );
    assert(
      body.token === 'mock-rtc-rtm-token',
      'GET /api/generate-agora-token should return the built token',
    );
    assert(
      body.uid === '4321',
      'GET /api/generate-agora-token should preserve the requested uid',
    );
    assert(
      body.channel === 'test-channel',
      'GET /api/generate-agora-token should preserve the requested channel',
    );

    assert(
      Array.isArray(tokenBuilderArgs),
      'GET /api/generate-agora-token should call buildTokenWithRtm',
    );
    assert(
      tokenBuilderArgs?.[2] === 'test-channel',
      'buildTokenWithRtm should use the requested channel',
    );
    assert(
      tokenBuilderArgs?.[3] === '4321',
      'buildTokenWithRtm should receive the requested uid as account string',
    );
  } finally {
    RtcTokenBuilder.buildTokenWithRtm = originalBuildTokenWithRtm;
  }
}

async function verifyGenerateAgoraTokenReplacesZeroUid() {
  const { GET: generateAgoraToken } =
    await import('../app/api/generate-agora-token/route');
  const originalBuildTokenWithRtm = RtcTokenBuilder.buildTokenWithRtm;
  let tokenBuilderArgs: unknown[] | null = null;

  RtcTokenBuilder.buildTokenWithRtm = ((...args: unknown[]) => {
    tokenBuilderArgs = args;
    return 'mock-rtc-rtm-token';
  }) as typeof RtcTokenBuilder.buildTokenWithRtm;

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/generate-agora-token?uid=0&channel=test-channel',
    );
    const response = await generateAgoraToken(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'GET /api/generate-agora-token?uid=0 should return 200',
    );
    assert(
      typeof body.uid === 'string' && body.uid !== '0',
      'GET /api/generate-agora-token?uid=0 should generate an RTM-safe uid',
    );
    assert(
      Array.isArray(tokenBuilderArgs) && tokenBuilderArgs[3] === body.uid,
      'buildTokenWithRtm should mint the token for the generated uid',
    );
  } finally {
    RtcTokenBuilder.buildTokenWithRtm = originalBuildTokenWithRtm;
  }
}

async function verifyInviteAgentValidation() {
  const { POST: inviteAgent } = await import('../app/api/invite-agent/route');
  const request = new NextRequest('http://localhost:3000/api/invite-agent', {
    body: JSON.stringify({ channel_name: 'missing-requester' }),
    method: 'POST',
  });
  const response = await inviteAgent(request);
  const body = await getJson(response);

  assert(
    response.status === 400,
    'POST /api/invite-agent should reject missing fields',
  );
  assert(
    body.error === 'channel_name and requester_id are required',
    'POST /api/invite-agent should explain validation failure',
  );
  for (const invalid of [
    { model: 'unknown' },
    // Any model outside the supported list is rejected, including the translate model.
    { model: 'not-a-real-model' },
    { model: 'gemini-4-live-translate' },
    { model: 'models/gemini-3.8-live-translate' },
    { model: '' },
    // Plain 3.8 has no thinking level.
    ...THINKING_LEVELS.map((level) => ({ model: 'models/gemini-3.8-live', thinking_level: level })),
    ...['', 'none', 'minimal', 'HIGH', 'max', 1, true, null].map((level) => ({ model: 'gemini-4-live', thinking_level: level })),
    ...['models/gemini-live-1', 'models/gemini-live-duplex-1'].flatMap((model) => ['', 'none', 'HIGH', 1, null].map((level) => ({ model, thinking_level: level }))),
    ...['', 'none', 'HIGH', 1].map((level) => ({ model: 'models/gemini-3.8-live-extended-thinking', thinking_level: level })),
    ...['', 'none', 'minimal', 'HIGH', 'max', 1, true, null].map((level) => ({ thinking_level: level })),
  ] as Array<Record<string, unknown>>) {
    const response = await inviteAgent(new NextRequest('http://localhost:3000/api/invite-agent', {
      body: JSON.stringify({ requester_id: 'user-1', channel_name: 'test-channel', ...invalid }),
      method: 'POST',
    }));
    assert(response.status === 400, `POST /api/invite-agent should reject ${JSON.stringify(invalid)}`);
    const errorBody = await getJson(response);
    if ('model' in invalid && !('thinking_level' in invalid)) {
      assert(
        typeof errorBody.error === 'string' && SUPPORTED_MODELS.every((m) => (errorBody.error as string).includes(m)),
        'unsupported model error should list the supported models',
      );
    }
    if (invalid.model === GEMINI_38_LIVE_MODEL && THINKING_LEVELS.includes(invalid.thinking_level as never)) {
      assert(
        errorBody.error === 'thinking level is not supported by models/gemini-3.8-live',
        'plain 3.8 should explain that a thinking level is not supported',
      );
    }
  }
}

function verifyModelConstantsMatchSdk() {
  assert(GEMINI_LIVE_1_MODEL === GeminiLiveModels.Live1, 'Gemini Live 1 ID should match the SDK');
  assert(GEMINI_LIVE_DUPLEX_1_MODEL === GeminiLiveDuplexModels.LiveDuplex1, 'Gemini Live Duplex 1 ID should match the SDK');
  assert(GEMINI_4_LIVE_MODEL === GeminiLiveModels.Live4, 'gemini-4-live ID should match the SDK');
  assert(GEMINI_38_LIVE_MODEL === GeminiLiveModels.Live38, 'gemini-3.8-live ID should match the SDK');
  assert(
    GEMINI_38_LIVE_EXTENDED_THINKING_MODEL === GeminiLiveModels.Live38ExtendedThinking,
    'gemini-3.8-live-extended-thinking ID should match the SDK',
  );
  assert(DEFAULT_MODEL === GEMINI_LIVE_DUPLEX_1_MODEL, 'Gemini Live Duplex 1 should be the default model');
  assert(
    JSON.stringify(THINKING_LEVELS) === JSON.stringify(GeminiThinkingLevels),
    'thinking levels should match the SDK GeminiThinkingLevels',
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type JoinJson = Record<string, any>;

// Same persona text as the Go and Python recipes.
const EXPECTED_GREETING = "Hi there! I'm Ada, your virtual assistant from Agora. How can I help?";
const EXPECTED_INSTRUCTIONS = [
  "You are Ada, an agentic developer advocate from Agora. You help developers understand and build with Agora's Conversational AI platform.",
  'Agora is a real-time communications company. The product you represent is the Agora Conversational AI Engine.',
  'If you do not know a specific fact about Agora, say so plainly and suggest checking docs.agora.io. Keep most replies to one or two sentences unless the user explicitly asks for more detail.',
].join('\n\n');

const GA_BASE = 'https://api-us-west-1.agora.io/api/conversational-ai-agent';
const PREVIEW_BASE = 'https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent';

function sortedKeys(value: unknown): string[] {
  return Object.keys((value ?? {}) as Record<string, unknown>).sort();
}

function assertKeys(actual: unknown, expected: string[], label: string) {
  assert(
    JSON.stringify(sortedKeys(actual)) === JSON.stringify([...expected].sort()),
    `${label} keys should be exactly [${[...expected].sort().join(', ')}] but were [${sortedKeys(actual).join(', ')}]`,
  );
}

async function verifyInviteAgentSuccess() {
  const { POST: inviteAgent } = await import('../app/api/invite-agent/route');
  const originalFetch = globalThis.fetch;
  let joinUrl = '';
  let featureHeader = '';
  let joinBody: JoinJson | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    joinUrl = String(input);
    featureHeader = new Headers(init?.headers).get('agora-feature') ?? '';
    joinBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ agent_id: 'mock-agent-id' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    for (const selection of [
      { body: {}, model: 'models/gemini-live-duplex-1' },
      { body: { model: 'models/gemini-live-1' }, model: 'models/gemini-live-1' },
      { body: { model: 'models/gemini-live-1', thinking_level: 'high' }, model: 'models/gemini-live-1', thinkingLevel: 'high' },
      { body: { model: 'models/gemini-live-duplex-1' }, model: 'models/gemini-live-duplex-1' },
      { body: { model: 'models/gemini-live-duplex-1', thinking_level: 'low' }, model: 'models/gemini-live-duplex-1', thinkingLevel: 'low' },
      { body: { model: 'gemini-4-live' }, model: 'gemini-4-live' },
      { body: { thinking_level: 'low' }, model: 'models/gemini-live-duplex-1', thinkingLevel: 'low' },
      { body: { model: 'gemini-4-live', thinking_level: 'medium' }, model: 'gemini-4-live', thinkingLevel: 'medium' },
      { body: { model: 'gemini-4-live', thinking_level: 'high' }, model: 'gemini-4-live', thinkingLevel: 'high' },
      { body: { model: 'models/gemini-3.8-live' }, model: 'models/gemini-3.8-live' },
      { body: { model: 'models/gemini-3.8-live-extended-thinking' }, model: 'models/gemini-3.8-live-extended-thinking' },
      { body: { model: 'models/gemini-3.8-live-extended-thinking', thinking_level: 'low' }, model: 'models/gemini-3.8-live-extended-thinking', thinkingLevel: 'low' },
    ] as Array<{ body: Record<string, unknown>; model: string; thinkingLevel?: string }>) {
      joinBody = null;
      joinUrl = '';
      featureHeader = '';
      const response = await inviteAgent(new NextRequest('http://localhost:3000/api/invite-agent', {
        body: JSON.stringify({ requester_id: 'user-4321', channel_name: 'test-channel', ...selection.body }),
        method: 'POST',
      }));
      const body = await getJson(response);
      const label = `POST /api/invite-agent (${selection.model}${selection.thinkingLevel ? `, thinking_level=${selection.thinkingLevel}` : ''})`;

      assert(response.status === 200, `${label} should return 200 on success`);
      assert(body.agent_id === 'mock-agent-id', `${label} should return the started agent id`);
      assert(body.state === 'RUNNING', `${label} should return RUNNING state`);

      // Host and gate: the SDK routes by model name. the preview-host models (models/gemini-live-1, models/gemini-live-duplex-1, gemini-4-live) use the
      // preview host with the gemini feature header; the 3.8 models use the
      // GA host with no feature header. The route sets neither itself.
      const isGa = selection.model.startsWith('models/gemini-3.8');
      const expectedBase = isGa ? GA_BASE : PREVIEW_BASE;
      assert(
        joinUrl === `${expectedBase}/v2/projects/${process.env.NEXT_PUBLIC_AGORA_APP_ID}/join`,
        `${label} should POST /join on the SDK-routed host (got ${joinUrl})`,
      );
      assert(!joinUrl.includes('partner.ai.agora.io') && !joinUrl.includes('/preview/api/'),
        `${label} must not use the legacy preview host`);
      assert(featureHeader === (isGa ? '' : 'gemini'),
        `${label} should send agora-feature: ${isGa ? '(none)' : 'gemini'} (got ${featureHeader})`);

      assert(joinBody !== null, `${label} should send a /join body`);
      const sent = joinBody as JoinJson;
      // Top level: only name + properties.
      assertKeys(sent, ['name', 'properties'], `${label} request body`);
      const props = sent.properties;
      // MLLM request: asr, llm, and tts must never appear, not even as null.
      for (const stage of ['asr', 'llm', 'tts']) {
        assert(!(stage in props), `${label} must not send properties.${stage}`);
      }
      // Required keys plus RTM, transcribe, and metrics/error keys (same as the original recipe).
      assertKeys(
        props,
        ['advanced_features', 'agent_rtc_uid', 'channel', 'mllm', 'parameters', 'remote_rtc_uids', 'token'],
        `${label} properties`,
      );
      assert(props.channel === 'test-channel', `${label} should pass the requested channel`);
      assert(props.agent_rtc_uid === '123456', `${label} should use the hardcoded agent UID`);
      assert(JSON.stringify(props.remote_rtc_uids) === JSON.stringify(['user-4321']),
        `${label} should scope the session to the requesting user`);
      assert(typeof props.token === 'string' && props.token.length > 0, `${label} should send a token`);
      // The model sends the GA Gemini MLLM body: MLLM is enabled with
      // advanced_features.enable_mllm, never mllm.enable. With mllm.enable in the
      // body (alone or alongside enable_mllm) RTM message.metrics never arrive.
      assertKeys(props.advanced_features, ['enable_mllm', 'enable_rtm'], `${label} advanced_features`);
      assert(
        props.advanced_features.enable_mllm === true && props.advanced_features.enable_rtm === true,
        `${label} advanced_features should be exactly { enable_mllm: true, enable_rtm: true } (no enable_tools)`,
      );
      assertKeys(
        props.parameters,
        ['audio_scenario', 'data_channel', 'enable_error_message', 'enable_metrics'],
        `${label} parameters`,
      );
      assert(props.parameters.data_channel === 'rtm' && props.parameters.enable_metrics === true
        && props.parameters.enable_error_message === true && props.parameters.audio_scenario === 'default',
        `${label} parameters should be { data_channel: "rtm", enable_metrics: true, enable_error_message: true, audio_scenario: "default" (SDK default) }`);

      const mllm = props.mllm;
      const isDuplex = selection.model === 'models/gemini-live-duplex-1';
      // Every supported model carries the persona.
      assert(!('enable' in mllm), `${label} must not send mllm.enable (it suppresses RTM message.metrics)`);
      assert(mllm.api_key === 'fake-google-key', `${label} should send the Google key at mllm.api_key`);
      assert(mllm.params.model === selection.model, `${label} should send the selected model`);
      assert(mllm.greeting_message === EXPECTED_GREETING,
        `${label} should send the shared greeting at mllm.greeting_message (every model, including Duplex 1)`);
      if (isDuplex) {
        // Gemini Live Duplex 1 uses the gemini_duplex vendor: Interactions URL,
        // server VAD always sent. English only, prebuilt voices only, no history
        // or text input, so the recipe sets no voice, language, or Google Search.
        assertKeys(mllm, ['api_key', 'greeting_message', 'params', 'turn_detection', 'url', 'vendor'], `${label} mllm`);
        assert(mllm.vendor === 'gemini_duplex', `${label} mllm.vendor should be gemini_duplex`);
        assert(mllm.url === 'wss://generativelanguage.googleapis.com/v1beta/interactions/live',
          `${label} should use the Interactions URL`);
        assert(mllm.turn_detection?.mode === 'server_vad' && Object.keys(mllm.turn_detection).length === 1,
          `${label} should send turn_detection { mode: "server_vad" } only`);
        assertKeys(mllm.params, ['instructions', 'model', ...(selection.thinkingLevel ? ['thinking_level'] : [])], `${label} mllm.params`);
      } else {
        assertKeys(mllm, ['api_key', 'greeting_message', 'params', 'url', 'vendor'], `${label} mllm`);
        assert(mllm.vendor === 'gemini', `${label} mllm.vendor should be gemini`);
        assert(mllm.url === 'https://generativelanguage.googleapis.com', `${label} should use the SDK default Gemini URL`);
        assertKeys(mllm.params, [
          'instructions', 'model', 'transcribe_agent', 'transcribe_user', 'voice',
          // Omitted when unset so the model uses its default.
          ...(selection.thinkingLevel ? ['thinking_level'] : []),
        ], `${label} mllm.params`);
        assert(mllm.params.voice === 'Puck', `${label} should use the SDK default Gemini voice`);
        assert(mllm.params.transcribe_agent === true && mllm.params.transcribe_user === true,
          `${label} should keep the transcribe flags that feed the transcript panel`);
        assert(!('turn_detection' in mllm), `${label} must not send turn_detection`);
      }
      for (const key of ['input_modalities', 'output_modalities', 'language_codes', 'language', 'google_search', 'failure_message']) {
        assert(!(key in mllm) && !(key in mllm.params), `${label} must not send ${key}`);
      }
      assert(mllm.params.instructions === EXPECTED_INSTRUCTIONS,
        `${label} should send the shared system prompt at mllm.params.instructions`);
      assert(mllm.params.thinking_level === selection.thinkingLevel,
        `${label} should send thinking_level only when selected`);
      assert(AGENT_GREETING === EXPECTED_GREETING && AGENT_INSTRUCTIONS === EXPECTED_INSTRUCTIONS,
        'lib/agent-persona.ts should keep the persona text shared with the Go and Python recipes');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function verifyStopConversationValidation() {
  const { POST: stopConversation } =
    await import('../app/api/stop-conversation/route');
  const request = new NextRequest(
    'http://localhost:3000/api/stop-conversation',
    {
      body: JSON.stringify({}),
      method: 'POST',
    },
  );
  const response = await stopConversation(request);
  const body = await getJson(response);

  assert(
    response.status === 400,
    'POST /api/stop-conversation should reject missing agent_id',
  );
  assert(
    body.error === 'agent_id is required',
    'POST /api/stop-conversation should explain validation failure',
  );
}

async function verifyStopConversationSuccess() {
  const { POST: stopConversation } =
    await import('../app/api/stop-conversation/route');
  const originalFetch = globalThis.fetch;
  let stopUrl = '';
  let featureHeader = '';
  let authorization = '';
  globalThis.fetch = async (input, init) => {
    stopUrl = String(input);
    const headers = new Headers(init?.headers);
    featureHeader = headers.get('agora-feature') ?? '';
    authorization = headers.get('Authorization') ?? '';
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/stop-conversation',
      {
        body: JSON.stringify({ agent_id: 'mock-agent-id' }),
        method: 'POST',
      },
    );
    const response = await stopConversation(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'POST /api/stop-conversation should return 200 on success',
    );
    assert(
      body.success === true,
      'POST /api/stop-conversation should return success',
    );
    assert(
      stopUrl.startsWith(`${PREVIEW_BASE}/v2/projects/`) &&
        !stopUrl.includes('/preview/api/') &&
        stopUrl.endsWith('/agents/mock-agent-id/leave'),
      'POST /api/stop-conversation should use the new preview host for the requested agent',
    );
    assert(
      featureHeader === 'gemini',
      'POST /api/stop-conversation should send the Gemini feature header',
    );
    assert(
      authorization.startsWith('agora token='),
      'POST /api/stop-conversation should authenticate with Token007',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function verifyStopConversationFallsBackForStandardEndpoint() {
  const { POST: stopConversation } =
    await import('../app/api/stop-conversation/route');
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    // The preview host does not know this agent (started on a 3.8 model).
    if (url.startsWith(PREVIEW_BASE)) {
      return new Response('{"reason":"NotFound"}', { status: 404, headers: { 'content-type': 'application/json' } });
    }
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const response = await stopConversation(new NextRequest('http://localhost:3000/api/stop-conversation', {
      body: JSON.stringify({ agent_id: 'ga-agent-id' }),
      method: 'POST',
    }));
    const body = await getJson(response);
    assert(response.status === 200 && body.success === true && body.state === undefined,
      'stop should succeed through the standard endpoint when the preview host returns 404');
    assert(urls.length === 2 && urls[1] === `${GA_BASE}/v2/projects/${process.env.NEXT_PUBLIC_AGORA_APP_ID}/agents/ga-agent-id/leave`,
      `stop should fall back to the standard endpoint (got ${urls.join(', ')})`);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// The pre-call UI builds the invite body's model fields with
// buildModelRequestFields. Check what the client sends for each model.
function verifyClientModelRequests() {
  assert(
    JSON.stringify(MODEL_OPTIONS.map((option) => option.id)) === JSON.stringify(SUPPORTED_MODELS),
    'the picker should offer every supported model, in order',
  );
  assert(MODEL_OPTIONS[0].id === DEFAULT_MODEL, 'the default model should be the first picker option');
  assert(
    JSON.stringify(MODEL_OPTIONS.map((option) => option.label)) ===
      JSON.stringify(['Gemini Live Duplex 1', 'Gemini Live 1', 'Gemini 4 Live', 'Gemini 3.8 Live', 'Gemini 3.8 Extended Thinking']),
    'picker labels should match the documented names',
  );
  assert(
    JSON.stringify(MODEL_OPTIONS.map((option) => option.hint)) ===
      JSON.stringify([
        'Default · English only · thinking level optional',
        'Thinking level optional',
        'Thinking level optional',
        'Previous generation',
        'Previous generation · thinking level optional',
      ]),
    'dropdown hints should match the documented text',
  );
  assert(modelLabel(GEMINI_LIVE_1_MODEL) === 'Gemini Live 1', 'modelLabel should name Gemini Live 1');
  assert(modelLabel(GEMINI_LIVE_DUPLEX_1_MODEL) === 'Gemini Live Duplex 1', 'modelLabel should name Gemini Live Duplex 1');
  assert(modelLabel(GEMINI_38_LIVE_MODEL) === 'Gemini 3.8 Live', 'modelLabel should name the in-call model');
  assert(modelLabel(GEMINI_38_LIVE_EXTENDED_THINKING_MODEL) === 'Gemini 3.8 Extended Thinking', 'modelLabel should name the in-call model');

  for (const model of SUPPORTED_MODELS) {
    const noLevel = buildModelRequestFields(model, undefined);
    assert(noLevel.model === model, `client should send ${model}`);
    assert(!('thinking_level' in noLevel), `client should omit thinking_level when unset for ${model}`);

    for (const level of THINKING_LEVELS) {
      const fields = buildModelRequestFields(model, level);
      assert(fields.model === model, `client should send ${model} with a level`);
      if (model === GEMINI_38_LIVE_MODEL) {
        assert(!('thinking_level' in fields), `client must never send thinking_level for ${model}`);
        assert(!supportsThinkingLevel(model) && resolveThinkingLevel(model, level) === undefined,
          'plain 3.8 should clear the thinking level');
      } else {
        assert(fields.thinking_level === level, `client should send thinking_level ${level} for ${model}`);
      }
    }
  }
}

async function main() {
  await verifyGenerateAgoraTokenRoute();
  await verifyGenerateAgoraTokenReplacesZeroUid();
  verifyModelConstantsMatchSdk();
  verifyClientModelRequests();
  await verifyInviteAgentValidation();
  await verifyInviteAgentSuccess();
  await verifyStopConversationValidation();
  await verifyStopConversationSuccess();
  await verifyStopConversationFallsBackForStandardEndpoint();

  console.log('API contract checks passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
