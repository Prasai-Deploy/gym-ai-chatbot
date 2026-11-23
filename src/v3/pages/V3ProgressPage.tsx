import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ProgressLayout } from '../../design-system/progress/ProgressLayout';

export const V3ProgressPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userName = user?.name || user?.email?.split('@')[0] || 'Athlete';

  return (
    <ProgressLayout
      userName={userName}
      onNavigateCoach={() => navigate('/v3/coach')}
    />
  );
};
