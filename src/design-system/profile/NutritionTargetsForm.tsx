import React, { useEffect, useState } from 'react';
import { Button } from '../components/Button';

const fields = [
  ['calorie_target_kcal', 'Daily calories (kcal)', 10000],
  ['protein_target_g', 'Protein (g)', 1000],
  ['carbs_target_g', 'Carbohydrates (g)', 2000],
  ['fat_target_g', 'Fat (g)', 1000],
  ['water_target_ml', 'Water (mL)', 10000],
] as const;

export function NutritionTargetsForm({
  targets,
  onSave,
}: {
  targets: any;
  onSave: (data: any) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    setValues(
      Object.fromEntries(fields.map(([key]) => [key, targets?.[key] == null ? '' : String(targets[key])])),
    );
  }, [targets]);
  return (
    <form
      className="rounded-2xl bg-[#11141D] border border-white/10 p-5 space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage('');
        try {
          await onSave(
            Object.fromEntries(fields.map(([key]) => [key, values[key] ? Number(values[key]) : null])),
          );
          setMessage('Daily targets saved.');
        } catch (error: any) {
          setMessage(error.message || 'Unable to save daily targets.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="font-bold text-white">Daily nutrition targets</h2>
      <p className="text-sm text-slate-400">
        Choose your own targets. Leave a field blank if you have not set a target.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map(([key, label, max]) => (
          <label className="text-sm text-slate-300" key={key}>
            {label}
            <input
              aria-label={label}
              type="number"
              min="1"
              max={max}
              step={key.endsWith('_g') ? '0.1' : '1'}
              value={values[key] || ''}
              onChange={(event) => setValues((previous) => ({ ...previous, [key]: event.target.value }))}
              className="block w-full min-h-[44px] rounded-lg bg-[#181C28] border border-slate-700 p-3"
            />
          </label>
        ))}
      </div>
      {message && (
        <p role="status" className="text-sm text-slate-300">
          {message}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving...' : 'Save daily targets'}
      </Button>
    </form>
  );
}
