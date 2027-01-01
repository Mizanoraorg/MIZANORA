'use client';
import { Sparkles } from 'lucide-react';
import { celebrateNewYear } from './NewYearFX';

// Small client island for the "Celebrate" button; the hero itself stays server markup.
export default function NewYearCelebrateButton() {
  return (
    <button type="button" onClick={celebrateNewYear}
      className="inline-flex items-center gap-1.5 rounded-full border border-white/50 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 active:scale-95">
      <Sparkles size={15} /> Celebrate
    </button>
  );
}
