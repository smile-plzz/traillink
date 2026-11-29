'use client';

import React from 'react';
import { OFFICIAL_ACCESS_STATUS_TOKENS, type OfficialAccessStatus } from '@design/tokens';
import { useI18n } from '../../i18n';

export function AccessStatusBadge({
  status,
  className = '',
}: {
  status: OfficialAccessStatus;
  className?: string;
}): React.JSX.Element {
  const { locale } = useI18n();
  const token = OFFICIAL_ACCESS_STATUS_TOKENS[status];

  return (
    <span
      role={token.ariaRole}
      data-testid={`access-status-${status}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs leading-normal ${token.badgeClassName} ${className}`}
    >
      <span>{token.label[locale]}</span>
    </span>
  );
}
