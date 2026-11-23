import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NutritionLayout } from '../../design-system/nutrition/NutritionLayout';

export const V3NutritionPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userName = user?.name || user?.email?.split('@')[0] || 'Athlete';

  return (
    <NutritionLayout
      userName={userName}
      onNavigateCoach={(prompt) => navigate('/v3/coach', { state: { initialPrompt: prompt } })}
    />
  );
};
