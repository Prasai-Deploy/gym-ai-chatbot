import React, { useState, useEffect } from 'react';
import { Sliders, Sun, Moon, Bell } from '../icons';
import { useTheme } from '../ThemeProvider';
import { cn } from '../tokens';

export interface ProfilePreferencesProps {
  initialUnitSystem?: 'metric' | 'imperial';
  initialNotifications?: boolean;
  onSavePreferences?: (unitSystem: 'metric' | 'imperial', notifications: boolean) => void;
  className?: string;
}

export const ProfilePreferences: React.FC<ProfilePreferencesProps> = React.memo(({
  initialUnitSystem = 'metric',
  initialNotifications = true,
  onSavePreferences,
  className,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [units, setUnits] = useState<'metric' | 'imperial'>(initialUnitSystem);

  useEffect(() => {
    setUnits(initialUnitSystem);
  }, [initialUnitSystem]);

  useEffect(() => {
    setNotifications(initialNotifications);
  }, [initialNotifications]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (unit: 'metric' | 'imperial', alerts: boolean) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await onSavePreferences?.(unit, alerts); setUnits(unit); setNotifications(alerts); }
    catch (err: any) { setError(err.message || 'Preferences were not saved.'); }
    finally { setBusy(false); }
  };
  const handleUnitChange = (unit: 'metric' | 'imperial') => void save(unit, notifications);
  const handleNotificationChange = () => void save(units, !notifications);

  return (
    <div className={cn('w-full rounded-2xl bg-[#11141D] border border-white/[0.07] p-5 sm:p-6 flex flex-col gap-4 select-none shadow-sm', className)}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-[0.12em] font-sans flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-indigo-400" />
          PREFERENCES & UNITS
        </span>
      </div>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex flex-col divide-y divide-white/[0.05]">
        {/* Theme Toggle */}
        <div className="flex items-center justify-between py-2.5 min-h-[44px]">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-white">Appearance Theme</span>
            <span className="text-[11px] text-slate-400">Current visual mode</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-xs font-semibold text-white transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {theme === 'dark' ? <Moon className="w-3.5 h-3.5 text-indigo-400" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
            <span className="capitalize">{theme} Mode</span>
          </button>
        </div>

        {/* Units Toggle */}
        <div className="flex items-center justify-between py-2.5 min-h-[44px]">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-white">Measurement Units</span>
            <span className="text-[11px] text-slate-400">Saved preference; workout entry currently uses kg.</span>
          </div>
          <div className="flex items-center p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
            <button
              type="button"
              onClick={() => handleUnitChange('metric')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all',
                units === 'metric' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              )}
            >
              Metric (kg/cm)
            </button>
            <button
              type="button"
              onClick={() => handleUnitChange('imperial')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all',
                units === 'imperial' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
              )}
            >
              Imperial (lbs/in)
            </button>
          </div>
        </div>

        {/* Notifications Toggle */}
        <div className="flex items-center justify-between py-2.5 min-h-[44px]">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-white">Notification preference</span>
            <span className="text-[11px] text-slate-400">Saved preference; delivery requires configured notifications.</span>
          </div>
          <button
            type="button"
            onClick={handleNotificationChange}
            className={cn(
              'px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
              notifications
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-white/[0.04] text-slate-400 border-white/[0.06]'
            )}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{notifications ? 'Enabled' : 'Disabled'}</span>
          </button>
        </div>
      </div>
    </div>
  );
});

ProfilePreferences.displayName = 'ProfilePreferences';
