'use client';

import { cn } from '@/lib/utils';
import { MODEL_OPTIONS, type SupportedModel } from '@/lib/gemini-4-live';

export function ModelChoice({
  model,
  onModelChange,
  disabled = false,
}: {
  model: SupportedModel;
  onModelChange: (model: SupportedModel) => void;
  disabled?: boolean;
}) {
  return <div className="mt-6 w-full text-left">
    <span id="model-label" className="text-sm font-medium text-white">Model</span>
    <div role="radiogroup" aria-labelledby="model-label"
      className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-[#444] bg-[#101010] p-1">
      {MODEL_OPTIONS.map(option => {
        const selected = option.id === model;
        return <button key={option.id} type="button" role="radio" aria-checked={selected}
          aria-label={option.label} title={option.label} disabled={disabled}
          tabIndex={selected ? 0 : -1}
          onClick={() => onModelChange(option.id)}
          onKeyDown={event => {
            const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
              : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
            if (step === 0) return;
            event.preventDefault();
            const index = MODEL_OPTIONS.findIndex(o => o.id === model);
            const next = MODEL_OPTIONS[(index + step + MODEL_OPTIONS.length) % MODEL_OPTIONS.length];
            onModelChange(next.id);
            const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
            buttons?.[MODEL_OPTIONS.indexOf(next)]?.focus();
          }}
          className={cn(
            'flex min-h-9 items-center justify-center rounded-md px-1.5 py-1.5 text-center text-xs font-medium leading-4 transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[#101010]',
            'disabled:pointer-events-none disabled:opacity-50',
            selected ? 'bg-primary text-black' : 'text-muted-foreground hover:bg-white/10 hover:text-white',
          )}>
          {option.shortLabel}
        </button>;
      })}
    </div>
  </div>;
}
