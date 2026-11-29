'use client';

import React from 'react';
import { SAFETY_DISCLAIMER_COPY } from '@design/tokens';
import { useI18n } from '../../i18n';

export function SafetyDisclaimerBanner({
  className = '',
}: {
  className?: string;
}): React.JSX.Element {
  const { locale } = useI18n();
  return (
    <div
      role="note"
      data-testid="safety-disclaimer-banner"
      className={`rounded-lg px-3.5 py-2.5 text-xs font-semibold leading-relaxed ${SAFETY_DISCLAIMER_COPY.className} ${className}`}
    >
      {SAFETY_DISCLAIMER_COPY.message[locale]}
    </div>
  );
}
