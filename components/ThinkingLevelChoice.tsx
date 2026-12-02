'use client';

import {
  THINKING_LEVEL_LABELS,
  THINKING_LEVELS,
  type ThinkingLevel,
} from '@/lib/gemini-4-live';

// Four stops: Default (nothing sent) then each thinking level.
const STOPS: ReadonlyArray<{ level: ThinkingLevel | undefined; label: string }> = [
  { level: undefined, label: 'Default' },
  ...THINKING_LEVELS.map(level => ({ level, label: THINKING_LEVEL_LABELS[level] })),
];

export function ThinkingLevelChoice({
  thinkingLevel,
  onThinkingLevelChange,
  disabled = false,
}: {
  thinkingLevel: ThinkingLevel | undefined;
  onThinkingLevelChange: (level: ThinkingLevel | undefined) => void;
  disabled?: boolean;
}) {
  const index = Math.max(0, STOPS.findIndex(stop => stop.level === thinkingLevel));
  const current = STOPS[index];
  const max = STOPS.length - 1;
  return <div className="mt-6 w-full text-left">
    <div className="flex items-baseline justify-between">
      <label htmlFor="thinking-level" className="text-sm font-medium text-white">Thinking level</label>
      <span id="thinking-level-value" className="text-sm font-medium text-primary">{current.label}</span>
    </div>
    <input id="thinking-level" type="range" min={0} max={max} step={1} value={index}
      disabled={disabled} aria-valuetext={current.label}
      onChange={event => onThinkingLevelChange(STOPS[Number(event.target.value)].level)}
      className="step-slider mt-3 w-full"
      style={{ ['--slider-fill' as string]: `${(index / max) * 100}%` }} />
    <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-muted-foreground">
      {STOPS.map((stop, i) =>
        <span key={stop.label} className={i === index ? 'font-medium text-white' : undefined}>{stop.label}</span>)}
    </div>
    <p className="mt-2 text-xs leading-5 text-muted-foreground">
      {current.level
        ? <>Sent as <code>mllm.params.thinking_level</code>. Higher levels reason more before answering.</>
        : <>Default sends no thinking level, so the model uses its own.</>}
    </p>
  </div>;
}
