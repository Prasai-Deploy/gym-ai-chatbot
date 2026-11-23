import { NutritionTargetsForm } from '../../design-system/profile/NutritionTargetsForm';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { PageContainer } from '../../design-system/shell/PageContainer';
import { ProfileLayout } from '../../design-system/profile/ProfileLayout';
import { httpClient } from '../../api/httpClient';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, AlertCircle } from '../../design-system/icons';

export const V3ProfilePage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Load real authenticated profile identity
  const { data: identityData, isLoading } = useQuery({
    queryKey: ['identity', 'me'],
    queryFn: async () => {
      const res: any = await httpClient.get('/identity/me');
      return res?.data || res;
    },
  });

  const userName = user?.name || identityData?.profile?.full_name || user?.email?.split('@')[0] || 'Athlete';
  const email = user?.email || identityData?.profile?.email || 'athlete@striva.app';
  const role = user?.role || 'STRIVA Member';

  const fitness = identityData?.fitness;
  const preferences = identityData?.preferences;

  const primaryGoal = fitness?.primary_goal || '';
  const initialHeightCm = fitness?.height_cm || 0;
  const initialWeightKg = fitness?.target_weight_kg || 0;
  const initialExperience = fitness?.level
    ? fitness.level.charAt(0).toUpperCase() + fitness.level.slice(1)
    : 'Beginner';

  const initialUnitSystem = preferences?.unit_system || 'metric';
  const initialNotifications = preferences?.push_notifications_enabled ?? true;

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback(null);
    }, 4000);
  };

  const handleSaveGoals = async (primary: string, secondary: string) => {
    try {
      await httpClient.patch('/identity/profile/fitness', { primary_goal: primary, secondary_goal: secondary });
      await queryClient.invalidateQueries({ queryKey: ['identity', 'me'] });
      showToast('success', 'Athlete goals updated successfully.');
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to update athlete goals.');
      throw err;
    }
  };

  const handleSaveFitnessProfile = async (data: { height: number; weight: number; experience: string; age: number; frequency: string }) => {
    if (data.height && (data.height < 50 || data.height > 260)) {
      showToast('error', 'Please enter a valid height between 50 and 260 cm.');
      throw new Error('Height must be between 50 and 260 cm.');
    }
    if (data.weight && (data.weight < 20 || data.weight > 350)) {
      showToast('error', 'Please enter a valid weight between 20 and 350 kg.');
      throw new Error('Target weight must be between 20 and 350 kg.');
    }

    try {
      await httpClient.patch('/identity/profile/fitness', {
        height_cm: data.height || null,
        target_weight_kg: data.weight || null,
        level: data.experience.toLowerCase(),
        age_years: data.age || null, training_frequency: data.frequency,
      });
      await queryClient.invalidateQueries({ queryKey: ['identity', 'me'] });
      showToast('success', 'Fitness profile and biometrics saved.');
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to update fitness profile.');
      throw err;
    }
  };

  const handleSavePreferences = async (unitSystem: 'metric' | 'imperial', notifs: boolean) => {
    try {
      await httpClient.patch('/identity/profile/preferences', {
        unit_system: unitSystem,
        push_notifications_enabled: notifs,
      });
      await queryClient.invalidateQueries({ queryKey: ['identity', 'me'] });
      showToast('success', 'Preferences updated.');
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to update preferences.');
      throw err;
    }
  };

  if (isLoading) return <p role="status" className="p-6 text-slate-400">Loading profile...</p>;
  if (!identityData) return <p role="alert" className="p-6 text-red-300">Unable to load your profile. Please refresh to retry.</p>;

  return (
    <PageContainer
      title="Profile"
      subtitle="Your personal athlete profile and preferences."
    >
      {feedback && (
        <div
          className={`fixed top-4 right-4 z-50 p-3 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold select-none animate-slide-in ${
            feedback.type === 'success'
              ? 'bg-emerald-950/90 border border-emerald-500/30 text-emerald-300'
              : 'bg-red-950/90 border border-red-500/30 text-red-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <ProfileLayout
        userName={userName}
        email={email}
        role={role}
        primaryGoal={primaryGoal}
        initialHeightCm={initialHeightCm}
        initialWeightKg={initialWeightKg}
        initialExperience={initialExperience}
        initialAge={fitness?.age_years || 0}
        primaryFrequency={fitness?.training_frequency || ''}
        secondaryGoal={fitness?.secondary_goal || ''}
        initialUnitSystem={initialUnitSystem}
        initialNotifications={initialNotifications}
        onSaveGoals={handleSaveGoals}
        onSaveFitnessProfile={handleSaveFitnessProfile}
        onSavePreferences={handleSavePreferences}
        onLogout={() => logout?.()}
      />
      <NutritionTargetsForm targets={fitness} onSave={async values => {
        await httpClient.patch('/identity/profile/fitness', values);
        await queryClient.invalidateQueries({ queryKey: ['identity', 'me'] });
        await queryClient.invalidateQueries({ queryKey: ['nutrition'] });
      }} />
    </PageContainer>
  );
};
