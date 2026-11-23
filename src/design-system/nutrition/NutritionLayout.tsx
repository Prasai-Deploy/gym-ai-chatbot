import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '../../api/httpClient';
import { trackingDayQuery } from '../../hooks/useStrivaApi';
import { MinimalNutritionHero } from './MinimalNutritionHero';
import { MinimalHydrationSection } from './MinimalHydrationSection';
import { LogMealModal } from './LogMealModal';
import { Button } from '../components/Button';
import { Card } from '../components/Card';

export interface NutritionLayoutProps {
  userName?: string;
  onNavigateCoach?: (prompt?: string) => void;
  className?: string;
}
export const NutritionLayout: React.FC<NutritionLayoutProps> = ({ onNavigateCoach, className = '' }) => {
  const cache = useQueryClient();
  const initialDay = new URLSearchParams(trackingDayQuery()).get('date')!;
  const [date, setDate] = useState(initialDay);
  const [editing, setEditing] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const daily = useQuery({
    queryKey: ['nutrition', 'daily', date],
    queryFn: async () => {
      const response: any = await httpClient.get('/nutrition/daily' + trackingDayQuery(date));
      return response.data;
    },
  });
  const history = useQuery({
    queryKey: ['nutrition', 'history'],
    queryFn: async () => {
      const response: any = await httpClient.get('/nutrition/history');
      return response.data as any[];
    },
  });
  const data = daily.data;
  const reload = async () => {
    await cache.invalidateQueries({ queryKey: ['nutrition'] });
  };
  const target = data?.targets;
  const saveMeal = async (meal: any) => {
    setBusy(true);
    setError(null);
    try {
      const payload = { ...meal, name: undefined, food_name: meal.name, date };
      if (editing) await httpClient.patch('/nutrition/meals/' + editing.id, payload);
      else await httpClient.post('/nutrition/meals', payload);
      await reload();
      setOpen(false);
      setEditing(null);
    } catch (err: any) {
      setError(err.message || 'Meal was not saved. Please retry.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={'w-full max-w-4xl mx-auto px-4 py-6 space-y-6 text-slate-200 ' + className}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold text-white">Nutrition & Fuel</h1>
        <label className="text-sm">
          Tracking date
          <input
            aria-label="Nutrition date"
            type="date"
            max={initialDay}
            value={date}
            onChange={(event) => {
              if (event.target.value) setDate(event.target.value);
            }}
            className="block rounded-lg bg-[#181C28] p-3 text-white"
          />
        </label>
      </div>
      {daily.isLoading && <p role="status">Loading meals and hydration...</p>}
      {daily.error && (
        <p role="alert" className="text-red-300">
          {daily.error.message}
          <button className="ml-3 underline" onClick={() => void reload()}>
            Retry
          </button>
        </p>
      )}
      {data && (
        <>
          <MinimalNutritionHero
            nutritionScore={data.targetProgress}
            caloriesLogged={data.totalCalories}
            caloriesTarget={target?.calorie_target_kcal}
            proteinLoggedGrams={data.totalProtein}
            proteinTargetGrams={target?.protein_target_g}
            headline={
              data.targetProgress === null
                ? 'Logged totals. Set your daily targets in Profile to view target progress.'
                : 'Progress toward your saved daily targets.'
            }
          />
          {!data.targetsAvailable && (
            <p role="alert">Your daily targets could not be loaded. Meal totals remain available.</p>
          )}
          <Card className="p-5 space-y-3">
            <div className="flex justify-between gap-3">
              <h2 className="font-bold">Meals - {date}</h2>
              <Button
                onClick={() => {
                  setEditing(null);
                  setError(null);
                  setOpen(true);
                }}
              >
                + Log Meal
              </Button>
            </div>
            {data.meals.length ? (
              data.meals.map((meal: any) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 py-3"
                  key={meal.id}
                >
                  <div>
                    <p className="font-bold">{meal.food_name}</p>
                    <p className="text-xs text-slate-400">
                      {meal.calories} kcal / protein {meal.protein_g}g / carbs {meal.carbs_g}g / fats{' '}
                      {meal.fats_g}g
                    </p>
                  </div>
                  <button
                    className="min-h-[44px] underline"
                    aria-label={'Edit ' + meal.food_name}
                    onClick={() => {
                      setEditing(meal);
                      setError(null);
                      setOpen(true);
                    }}
                  >
                    Edit meal
                  </button>
                </div>
              ))
            ) : (
              <p>No meals recorded on this date.</p>
            )}
          </Card>
          <MinimalHydrationSection
            initialLiters={data.totalWaterMl === null ? undefined : data.totalWaterMl / 1000}
            targetLiters={target?.water_target_ml ? target.water_target_ml / 1000 : undefined}
            isTelemetryOffline={!data.hydrationAvailable}
            onLogWater={async (amount) => {
              await httpClient.post('/nutrition/water', {
                amount_ml: amount,
                date,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              });
              await reload();
            }}
          />
          {!data.hydrationAvailable && (
            <p role="alert" className="text-amber-300">
              {data.hydrationError}
              <button className="ml-3 underline" onClick={() => void reload()}>
                Retry water history
              </button>
            </p>
          )}
          <p className="text-xs text-slate-400">
            Target progress averages the completed fraction of your saved calorie and macro targets, capped at
            100%. It is not a health or diet quality score. Water target:{' '}
            {target?.water_target_ml ? target.water_target_ml + ' mL' : 'not set'}.
          </p>
        </>
      )}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold">Meal history</h2>
        {history.isLoading ? (
          <p role="status">Loading meal history...</p>
        ) : history.error ? (
          <p role="alert">Unable to load meal history.</p>
        ) : history.data?.length ? (
          history.data.map((meal) => (
            <button
              className="block min-h-[44px] text-left underline"
              key={meal.id}
              onClick={() => setDate(meal.date)}
            >
              {meal.date} - {meal.food_name} - {meal.calories} kcal
            </button>
          ))
        ) : (
          <p>No meal history yet.</p>
        )}
      </Card>
      <Button
        variant="outline"
        onClick={() => onNavigateCoach?.('Help me review my logged meals and saved nutrition targets')}
      >
        Ask TRINETRA
      </Button>
      <p className="text-xs text-slate-400">
        A persistent diet-plan builder is not available in this MVP. You can record meals and ask TRINETRA for
        guidance.
      </p>
      <LogMealModal
        isOpen={open}
        initialMeal={editing}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        onSaveMeal={saveMeal}
        isSaving={busy}
        error={error}
      />
    </div>
  );
};
NutritionLayout.displayName = 'NutritionLayout';
