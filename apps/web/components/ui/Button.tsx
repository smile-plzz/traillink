'use client';

import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-emerald-800 text-white hover:bg-emerald-900 border border-emerald-900 focus:ring-emerald-700',
  secondary:
    'bg-white text-slate-900 hover:bg-slate-50 border border-slate-300 focus:ring-emerald-700',
  danger: 'bg-rose-700 text-white hover:bg-rose-800 border border-rose-800 focus:ring-rose-600',
  ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent',
};

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
}): React.JSX.Element {
  return (
    <button
      {...props}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
