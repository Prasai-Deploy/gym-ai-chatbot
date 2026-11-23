import React from 'react';
import { MinimalProfileHero } from './MinimalProfileHero';
import { ProfileGoals } from './ProfileGoals';
import { FitnessProfileSection } from './FitnessProfileSection';
import { ProfilePreferences } from './ProfilePreferences';
import { ConnectedDevicesSection } from './ConnectedDevicesSection';
import { AccountSettingsSection } from './AccountSettingsSection';
import { cn } from '../tokens';

export interface ProfileLayoutProps {
  userName?: string;
  email?: string;
  role?: string;
  avatarUrl?: string;
  primaryGoal?: string;
  secondaryGoal?: string;
  primaryFrequency?: string;
  initialHeightCm?: number;
  initialWeightKg?: number;
  initialAge?: number;
  initialExperience?: string;
  initialUnitSystem?: 'metric' | 'imperial';
  initialNotifications?: boolean;
  onSaveGoals?: (primary: string, secondary: string) => void;
  onSaveFitnessProfile?: (data: { height: number; weight: number; age: number; experience: string; frequency: string }) => void;
  onSavePreferences?: (unit: 'metric' | 'imperial', notifs: boolean) => void;
  onLogout?: () => void;
  className?: string;
}

export const ProfileLayout: React.FC<ProfileLayoutProps> = React.memo(({
  userName = 'Athlete',
  email = 'athlete@striva.app',
  role = 'STRIVA Member',
  avatarUrl,
  primaryGoal,
  secondaryGoal,
  primaryFrequency,
  initialHeightCm,
  initialWeightKg,
  initialAge,
  initialExperience,
  initialUnitSystem = 'metric',
  initialNotifications = true,
  onSaveGoals,
  onSaveFitnessProfile,
  onSavePreferences,
  onLogout = () => console.log('Logout'),
  className,
}) => {
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className={cn('w-full max-w-4xl mx-auto px-4 py-6 sm:py-8 flex flex-col gap-6 sm:gap-8', className)}>
      {/* 1. Header Identity */}
      <div className="flex flex-col gap-0.5 select-none">
        <span className="text-xs font-semibold text-slate-400 font-sans tracking-wide">
          {formattedDate}
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white font-display tracking-tight">
          Profile & Settings
        </h1>
      </div>

      {/* 2. Minimal Profile Hero */}
      <MinimalProfileHero
        userName={userName}
        email={email}
        role={role}

        avatarUrl={avatarUrl}
      />

      {/* 3. Goals Section */}
      <ProfileGoals
        primaryGoal={primaryGoal}
        secondaryGoal={secondaryGoal}
        primaryFrequency={primaryFrequency}
        onSaveGoals={onSaveGoals}
      />

      {/* 4. Fitness Profile Information */}
      <FitnessProfileSection
        initialHeightCm={initialHeightCm}
        initialWeightKg={initialWeightKg}
        initialAge={initialAge}
        initialFrequency={primaryFrequency}
        initialExperience={initialExperience}
        onSaveProfile={onSaveFitnessProfile}
      />

      {/* 5. Preferences & Settings */}
      <ProfilePreferences
        initialUnitSystem={initialUnitSystem}
        initialNotifications={initialNotifications}
        onSavePreferences={onSavePreferences}
      />

      {/* 6. Connected Wearables & Integrations */}
      <p className="text-xs text-slate-400">Wearable connection management is not available in this profile.</p>

      {/* 7. Account & Security */}
      <AccountSettingsSection
        onLogout={onLogout}
      />
    </div>
  );
});

ProfileLayout.displayName = 'ProfileLayout';
