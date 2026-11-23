import React from 'react';

export interface SubscriptionRequiredProps {
  featureName?: string;
  className?: string;
}

/** Retired paywall export. Service failures never lead to a purchase journey. */
export function SubscriptionRequired({ featureName, className = '' }: SubscriptionRequiredProps) {
  return <p role="alert" className={className}>Unable to load {featureName || 'this feature'}. Please reload and try again.</p>;
}
