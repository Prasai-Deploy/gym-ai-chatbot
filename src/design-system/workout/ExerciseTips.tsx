import React from 'react';

export interface ExerciseTipsProps {
  tips?: string[];
  coachNote?: string;
  className?: string;
}

export const ExerciseTips: React.FC<ExerciseTipsProps> = React.memo(({
  tips = [],
  coachNote,
  className,
}) => {
  if (!tips.length && !coachNote) return null;
  return (
    <div className={`p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex flex-col gap-2 text-xs select-none ${className}`}>
      <span className="font-bold text-white">Exercise notes</span>

      <ul className="flex flex-col gap-1 text-slate-300 list-disc list-inside">
        {tips.map((tip, idx) => (
          <li key={idx} className="leading-relaxed">{tip}</li>
        ))}
      </ul>

      {coachNote && (
        <div className="mt-1 p-2 rounded-xl bg-slate-950/60 border border-white/5 text-[11px] text-indigo-300 font-medium flex items-center gap-1.5">
          <span>{coachNote}</span>
        </div>
      )}
    </div>
  );
});

ExerciseTips.displayName = 'ExerciseTips';
