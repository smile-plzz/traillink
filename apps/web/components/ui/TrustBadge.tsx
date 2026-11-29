'use client';

import React from 'react';
import {
  VERIFICATION_LABEL_TOKENS,
  VERIFICATION_TIER_TOKENS,
  type VerificationLabel,
  type VerificationTier,
} from '@design/tokens';
import { useI18n } from '../../i18n';

export function TrustBadge({
  label,
  short = false,
  className = '',
}: {
  label: VerificationLabel;
  short?: boolean;
  className?: string;
}): React.JSX.Element {
  const { locale } = useI18n();
  const token = VERIFICATION_LABEL_TOKENS[label];
  const text = short ? token.shortLabel[locale] : token.label[locale];

  return (
    <span
      role={token.ariaRole}
      title={token.description[locale]}
      data-testid={`trust-badge-${label}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-normal ${token.badgeClassName} ${className}`}
    >
      <span aria-hidden="true">{token.isOfficialAuthority ? '🛡️' : '•'}</span>
      <span>{text}</span>
    </span>
  );
}

export function TierBadge({
  tier,
  className = '',
}: {
  tier: VerificationTier;
  className?: string;
}): React.JSX.Element {
  const { locale } = useI18n();
  const token = VERIFICATION_TIER_TOKENS[tier];

  return (
    <span
      data-testid={`tier-badge-${tier}`}
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold leading-normal ${token.badgeClassName} ${className}`}
    >
      {token.shortLabel[locale]}
    </span>
  );
}
