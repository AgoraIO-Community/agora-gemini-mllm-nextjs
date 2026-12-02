'use client';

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
    <label htmlFor="model" className="text-sm font-medium text-white">Model</label>
    <select id="model" value={model} disabled={disabled}
      onChange={event => onModelChange(event.target.value as SupportedModel)}
      className="mt-2 w-full rounded-lg border border-[#444] bg-[#101010] px-3 py-2 text-sm text-white disabled:opacity-60">
      {MODEL_OPTIONS.map(option =>
        <option key={option.id} value={option.id}>{option.label}</option>)}
    </select>
  </div>;
}
