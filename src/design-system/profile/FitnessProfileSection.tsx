import React, { useState, useEffect } from 'react';
import { Dumbbell, Edit3, Check } from '../icons';
import { cn } from '../tokens';

export interface FitnessProfileSectionProps {
  initialHeightCm?: number;
  initialWeightKg?: number;
  initialAge?: number;
  initialExperience?: string;
  initialFrequency?: string;
  onSaveProfile?: (data: { height: number; weight: number; age: number; experience: string; frequency: string }) => void;
  className?: string;
}

export const FitnessProfileSection: React.FC<FitnessProfileSectionProps> = React.memo(({
  initialHeightCm = 0,
  initialWeightKg = 0,
  initialAge = 0,
  initialExperience = 'Beginner',
  initialFrequency = '',
  onSaveProfile,
  className,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [height, setHeight] = useState(initialHeightCm);
  const [weight, setWeight] = useState(initialWeightKg);
  const [age, setAge] = useState(initialAge);
  const [experience, setExperience] = useState(initialExperience);
  const [frequency, setFrequency] = useState(initialFrequency);

  useEffect(() => {
    setHeight(initialHeightCm);
    setWeight(initialWeightKg);
    if (initialExperience) setExperience(initialExperience);
  }, [initialHeightCm, initialWeightKg, initialExperience]);

  useEffect(() => { setAge(initialAge); setFrequency(initialFrequency); }, [initialAge, initialFrequency]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const handleSave = async () => {
    if (saving) return;
    setSaving(true); setError('');
    try { await onSaveProfile?.({ height, weight, age, experience, frequency }); setIsEditing(false); }
    catch (err: any) { setError(err.message || 'Profile was not saved. Please retry.'); }
    finally { setSaving(false); }
  };

  return (
    <div className={cn('w-full rounded-2xl bg-[#11141D] border border-white/[0.07] p-5 sm:p-6 flex flex-col gap-4 select-none shadow-sm', className)}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-[0.12em] font-sans flex items-center gap-1.5">
          <Dumbbell className="w-3.5 h-3.5 text-lime-400" />
          FITNESS PROFILE & BIOMETRICS
        </span>

        <button
          type="button"
          onClick={() => (isEditing ? handleSave() : setIsEditing(true))}
          className="text-xs font-semibold text-lime-400 hover:text-lime-300 flex items-center gap-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 rounded"
        >
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {isEditing ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Save</span>
            </>
          ) : (
            <>
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </>
          )}
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {isEditing ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-400">Height (cm)</label>
            <input
              type="number"
              aria-label="Height in centimeters"
              value={height || ''}
              onChange={(e) => setHeight(Number(e.target.value))}
              min="50"
              max="250"
              className="w-full px-3 py-2 rounded-xl bg-[#181C28] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-lime-500"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-400">Target weight (kg)</label>
            <input
              type="number"
              aria-label="Target weight in kilograms"
              value={weight || ''}
              onChange={(e) => setWeight(Number(e.target.value))}
              min="30"
              max="300"
              className="w-full px-3 py-2 rounded-xl bg-[#181C28] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-lime-500"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-400">Experience Level</label>
            <select
              aria-label="Experience level"
              value={experience.toLowerCase()}
              onChange={(e) => setExperience(e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1))}
              className="w-full px-3 py-2 rounded-xl bg-[#181C28] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-lime-500"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="elite">Elite</option>
            </select>
          </div>
          <label className="text-[11px] font-semibold text-slate-400">Age (years)<input aria-label="Age in years" type="number" min="13" max="120" value={age || ''} onChange={event => setAge(Number(event.target.value))} className="w-full px-3 py-2 rounded-xl bg-[#181C28] border border-white/10 text-white" /></label>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-400">Training Frequency</label>
            <input
              type="text"
              aria-label="Training frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#181C28] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-lime-500"
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-white/[0.05]">
          <div className="flex items-center justify-between py-2.5 min-h-[44px]">
            <span className="text-xs text-slate-400">Height</span>
            <span className="text-sm font-bold text-white font-display tabular-nums">{height ? height + ' cm' : 'Not set'}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 min-h-[44px]">
            <span className="text-xs text-slate-400">Target Weight</span>
            <span className="text-sm font-bold text-white font-display tabular-nums">{weight ? weight + ' kg' : 'Not set'}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 min-h-[44px]">
            <span className="text-xs text-slate-400">Experience Level</span>
            <span className="text-sm font-bold text-white capitalize">{experience}</span>
          </div>
          <div className="flex items-center justify-between py-2.5 min-h-[44px]">
            <span className="text-xs text-slate-400">Training Frequency</span>
            <span className="text-sm font-bold text-white">{frequency || 'Not set'}</span>
          </div>
        </div>
      )}
    </div>
  );
});

FitnessProfileSection.displayName = 'FitnessProfileSection';
