import React from 'react';
export interface ProgressTrendProps {
  hasHistory?: boolean;
  trendPoints?: number[];
  series?: Array<{ date: string; volume_kg: number; workout_count: number }>;
  className?: string;
}
export const ProgressTrend: React.FC<ProgressTrendProps> = ({ series = [], className = '' }) => {
  const hasWorkouts = series.some((day) => day.workout_count > 0);
  const max = Math.max(1, ...series.map((day) => day.volume_kg));
  const points = series
    .map(
      (day, index) =>
        `${25 + (index / Math.max(1, series.length - 1)) * 550},${150 - (day.volume_kg / max) * 120}`,
    )
    .join(' ');
  return (
    <section className={'rounded-2xl bg-[#11141D] border border-white/10 p-5 space-y-4 ' + className}>
      <h3 className="text-sm font-bold text-white">Weekly workout history</h3>
      <p className="text-xs text-slate-400">Last 7 calendar days / completed workouts only</p>
      {hasWorkouts ? (
        <svg
          viewBox="0 0 600 175"
          className="w-full h-auto"
          role="img"
          aria-label="Daily completed workout volume in kilograms"
        >
          <polyline fill="none" stroke="#84cc16" strokeWidth="3" points={points} />
          {series.map((day, index) => (
            <text
              key={day.date}
              x={25 + (index / Math.max(1, series.length - 1)) * 550}
              y="170"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="10"
            >
              {day.date.slice(5)}
            </text>
          ))}
        </svg>
      ) : (
        <p className="text-slate-400">No completed workouts in the last 7 days.</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-slate-300">
          <caption className="sr-only">Persisted workout totals by day</caption>
          <thead>
            <tr>
              <th className="text-left py-2">Date</th>
              <th>Workouts</th>
              <th>Volume (kg)</th>
            </tr>
          </thead>
          <tbody>
            {series.map((day) => (
              <tr key={day.date}>
                <td className="py-2">{day.date}</td>
                <td className="text-center">{day.workout_count}</td>
                <td className="text-center">{day.volume_kg.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
