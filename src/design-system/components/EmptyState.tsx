import React from 'react';
import { Button, ButtonVariant } from './Button';
import { HelpCircle } from '../icons';
import { cn } from '../tokens';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  actionVariant?: ButtonVariant;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon = <HelpCircle className="w-10 h-10 text-slate-500" />,
  actionLabel,
  actionVariant = 'primary',
  onAction,
  className,
}) => {
  return (
    <div
      className={cn(
        'ds-empty flex flex-col items-center justify-center p-8 text-center rounded-3xl bg-[#11141D]/50 border border-dashed border-white/[0.09] gap-4 max-w-md mx-auto my-6 select-none',
        className
      )}
    >
      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
        {icon}
      </div>

      <div className="flex flex-col gap-1">
        <h4 className="ds-text text-base font-bold text-white tracking-tight">{title}</h4>
        <p className="ds-muted text-xs text-slate-400 leading-relaxed max-w-xs">{description}</p>
      </div>

      {actionLabel && onAction && (
        <Button variant={actionVariant} size="sm" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
