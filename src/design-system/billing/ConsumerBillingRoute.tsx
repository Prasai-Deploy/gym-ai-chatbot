import React from 'react';
import { Navigate } from 'react-router-dom';

/** Compatibility boundary for retired consumer purchase screens. Children never mount. */
export function ConsumerBillingRoute(_props: { children: React.ReactNode }) {
  return <Navigate to="/v3/dashboard" replace />;
}
