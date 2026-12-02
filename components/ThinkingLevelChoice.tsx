'use client';

import {
  THINKING_LEVEL_LABELS,
  THINKING_LEVELS,
  type ThinkingLevel,
} from '@/lib/gemini-4-live';

export function ThinkingLevelChoice({
  thinkingLevel,
  onThinkingLevelChange,
  disabled = false,
}: {
  thinkingLevel: ThinkingLevel | undefined;
  onThinkingLevelChange: (level: ThinkingLevel | undefined) => void;
  disabled?: boolean;
}) {
  return <div className="mt-6 w-full text-left">
    <label htmlFor="thinking-level" className="text-sm font-medium text-white">Thinking level</label>
    <select id="thinking-level" value={thinkingLevel ?? ''} disabled={disabled}
      onChange={event => onThinkingLevelChange(
        event.target.value === '' ? undefined : event.target.value as ThinkingLevel)}
      className="mt-2 w-full rounded-lg border border-[#444] bg-[#101010] px-3 py-2 text-sm text-white disabled:opacity-60">
      <option value="">Default (not sent)</option>
      {THINKING_LEVELS.map(level =>
        <option key={level} value={level}>{THINKING_LEVEL_LABELS[level]}</option>)}
    </select>
    <p className="mt-2 text-xs leading-5 text-muted-foreground">
      Sent as <code>mllm.params.thinking_level</code>. Higher levels reason more before answering.
    </p>
  </div>;
}
