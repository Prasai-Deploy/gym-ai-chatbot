import React from 'react';
import { useNavigate } from 'react-router-dom';
import { WorkoutLayout } from '../../design-system/workout/WorkoutLayout';

export const V3WorkoutPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <WorkoutLayout
      onFinishWorkoutComplete={() => navigate('/v3/dashboard')}
      onOpenCoach={() => navigate('/v3/coach')}
    />
  );
};
