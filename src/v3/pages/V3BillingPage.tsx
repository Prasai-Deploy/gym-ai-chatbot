import React from 'react';
import { Navigate } from 'react-router-dom';

export const V3BillingPage: React.FC = () => {
  return <Navigate to="/past-payments" replace />;
};

