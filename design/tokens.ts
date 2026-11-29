/**
 * TrailLink Strongly-Typed Design Tokens (Release 1 MVP)
 *
 * Aligns 1:1 with:
 * - contracts/openapi.json (schemas)
 * - docs/policy/trust-policy.md (POL-TRUST-001)
 * - apps/web/i18n/glossary-core.json (A14 T-110)
 * - design/design-tokens.md & design/tokens.css
 */

export type LocaleCode = 'en' | 'bn';

export type VerificationTier = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

export type VerificationLabel =
  | 'officially_verified'
  | 'locally_confirmed'
  | 'recent_visitor_report'
  | 'community_corroborated'
  | 'unverified'
  | 'outdated'
  | 'disputed';

export type OfficialAccessStatus =
  | 'open'
  | 'restricted'
  | 'permit_required'
  | 'closed'
  | 'seasonal_closure'
  | 'unverified';

export type AvailabilityStatus = 'available' | 'limited' | 'full' | 'closed' | 'unknown';

export type FreshnessState = 'fresh' | 'aging' | 'stale';

export type ModerationStatus =
  | 'published'
  | 'withheld_review'
  | 'under_review'
  | 'flagged'
  | 'restricted'
  | 'hidden'
  | 'removed'
  | 'archived';

export type TokenIconName =
  | 'shield-check'
  | 'shield-alert'
  | 'shield-question'
  | 'check-circle'
  | 'file-badge'
  | 'alert-triangle'
  | 'calendar-off'
  | 'ban'
  | 'help-circle'
  | 'users'
  | 'user-check'
  | 'clock'
  | 'clock-alert'
  | 'lock'
  | 'eye-off'
  | 'archive'
  | 'wifi-off'
  | 'info';

export type SemanticAriaRole = 'status' | 'note' | 'alert' | 'region';

export interface BilingualCopy {
  readonly en: string;
  readonly bn: string;
}

export interface TokenColorSpec {
  readonly bg: string;
  readonly border: string;
  readonly text: string;
  readonly cssVars: {
    readonly bg: string;
    readonly border: string;
    readonly text: string;
  };
}

export interface VerificationLabelToken {
  readonly value: VerificationLabel;
  readonly i18nKey: string;
  readonly label: BilingualCopy;
  readonly shortLabel: BilingualCopy;
  readonly description: BilingualCopy;
  readonly icon: TokenIconName;
  readonly ariaRole: SemanticAriaRole;
  readonly isOfficialAuthority: boolean;
  readonly badgeClassName: string;
  readonly colors: TokenColorSpec;
}

export interface OfficialAccessStatusToken {
  readonly value: OfficialAccessStatus;
  readonly i18nKey: string;
  readonly label: BilingualCopy;
  readonly icon: TokenIconName;
  readonly ariaRole: SemanticAriaRole;
  readonly badgeClassName: string;
  readonly bannerClassName: string;
  readonly colors: TokenColorSpec;
}

export interface AvailabilityStatusToken {
  readonly value: AvailabilityStatus;
  readonly i18nKey: string;
  readonly label: BilingualCopy;
  readonly icon: TokenIconName;
  readonly ariaRole: SemanticAriaRole;
  readonly badgeClassName: string;
  readonly colors: TokenColorSpec;
}

export interface FreshnessStateToken {
  readonly value: FreshnessState;
  readonly i18nKey: string;
  readonly label: BilingualCopy;
  readonly icon: TokenIconName;
  readonly ariaRole: SemanticAriaRole;
  readonly badgeClassName: string;
  readonly colors: TokenColorSpec;
}

export interface ModerationStatusToken {
  readonly value: ModerationStatus;
  readonly label: BilingualCopy;
  readonly icon: TokenIconName;
  readonly ariaRole: SemanticAriaRole;
  readonly publicVisible: boolean;
  readonly freezesVoting: boolean;
  readonly badgeClassName: string;
  readonly colors: TokenColorSpec;
}

export interface VerificationTierToken {
  readonly value: VerificationTier;
  readonly i18nKey: string;
  readonly label: BilingualCopy;
  readonly shortLabel: BilingualCopy;
  readonly badgeClassName: string;
  readonly colors: TokenColorSpec;
}

export const VERIFICATION_LABEL_TOKENS: Readonly<
  Record<VerificationLabel, VerificationLabelToken>
> = {
  officially_verified: {
    value: 'officially_verified',
    i18nKey: 'common.trust.officially_verified',
    label: {
      en: 'Officially Verified (L4)',
      bn: 'আনুষ্ঠানিকভাবে যাচাইকৃত (L4)',
    },
    shortLabel: {
      en: 'Official (L4)',
      bn: 'অফিশিয়াল (L4)',
    },
    description: {
      en: 'Confirmed by an L4 authorised notice verifier against an administrative reference.',
      bn: 'নির্ধারিত প্রশাসনিক সূত্রের ভিত্তিতে L4 অনুমোদিত যাচাইকারী কর্তৃক নিশ্চিতকৃত।',
    },
    icon: 'shield-check',
    ariaRole: 'status',
    isOfficialAuthority: true,
    badgeClassName:
      'bg-[var(--tl-trust-officially-verified-bg,#1E293B)] text-[var(--tl-trust-officially-verified-text,#FFFFFF)] border-2 border-[var(--tl-trust-officially-verified-border,#0F172A)] font-bold tracking-wide shadow-sm',
    colors: {
      bg: '#1E293B',
      border: '#0F172A',
      text: '#FFFFFF',
      cssVars: {
        bg: 'var(--tl-trust-officially-verified-bg)',
        border: 'var(--tl-trust-officially-verified-border)',
        text: 'var(--tl-trust-officially-verified-text)',
      },
    },
  },
  locally_confirmed: {
    value: 'locally_confirmed',
    i18nKey: 'common.trust.locally_confirmed',
    label: {
      en: 'Locally Confirmed',
      bn: 'স্থানীয়ভাবে নিশ্চিতকৃত',
    },
    shortLabel: {
      en: 'Local Confirm',
      bn: 'স্থানীয় তথ্য',
    },
    description: {
      en: 'Direct update from a verified L3 local provider; does not set official route access.',
      bn: 'যাচাইকৃত স্থানীয় সেবাদাতা (L3) কর্তৃক প্রদত্ত তথ্য; আনুষ্ঠানিক প্রবেশাধিকার নির্ধারণ করে না।',
    },
    icon: 'user-check',
    ariaRole: 'status',
    isOfficialAuthority: false,
    badgeClassName:
      'bg-[var(--tl-trust-locally-confirmed-bg,#DCFCE7)] text-[var(--tl-trust-locally-confirmed-text,#14532D)] border border-[var(--tl-trust-locally-confirmed-border,#16A34A)] font-semibold',
    colors: {
      bg: '#DCFCE7',
      border: '#16A34A',
      text: '#14532D',
      cssVars: {
        bg: 'var(--tl-trust-locally-confirmed-bg)',
        border: 'var(--tl-trust-locally-confirmed-border)',
        text: 'var(--tl-trust-locally-confirmed-text)',
      },
    },
  },
  recent_visitor_report: {
    value: 'recent_visitor_report',
    i18nKey: 'common.trust.recent_visitor_report',
    label: {
      en: 'Recent Visitor Report',
      bn: 'সাম্প্রতিক ভ্রমণকারীর প্রতিবেদন',
    },
    shortLabel: {
      en: 'Visitor Report',
      bn: 'ভ্রমণকারী রিপোর্ট',
    },
    description: {
      en: 'First-hand observation by an L1+ trekker; not an official access notice.',
      bn: 'একজন ভ্রমণকারীর (L1+) প্রত্যক্ষ অভিজ্ঞতা; আনুষ্ঠানিক বিজ্ঞপ্তি নয়।',
    },
    icon: 'info',
    ariaRole: 'note',
    isOfficialAuthority: false,
    badgeClassName:
      'bg-[var(--tl-trust-recent-visitor-report-bg,#F8FAFC)] text-[var(--tl-trust-recent-visitor-report-text,#0C4A6E)] border border-[var(--tl-trust-recent-visitor-report-border,#0284C7)] font-medium',
    colors: {
      bg: '#F8FAFC',
      border: '#0284C7',
      text: '#0C4A6E',
      cssVars: {
        bg: 'var(--tl-trust-recent-visitor-report-bg)',
        border: 'var(--tl-trust-recent-visitor-report-border)',
        text: 'var(--tl-trust-recent-visitor-report-text)',
      },
    },
  },
  community_corroborated: {
    value: 'community_corroborated',
    i18nKey: 'common.trust.community_corroborated',
    label: {
      en: 'Community Corroborated',
      bn: 'কমিউনিটি দ্বারা সমর্থিত',
    },
    shortLabel: {
      en: 'Corroborated',
      bn: 'সমর্থিত',
    },
    description: {
      en: 'Consistent with multiple independent trekker observations; still unofficial.',
      bn: 'একাধিক স্বতন্ত্র ভ্রমণকারীর সাম্প্রতিক তথ্যের সাথে সামঞ্জস্যপূর্ণ; আনুষ্ঠানিক অনুমোদন নয়।',
    },
    icon: 'users',
    ariaRole: 'note',
    isOfficialAuthority: false,
    badgeClassName:
      'bg-[var(--tl-trust-community-corroborated-bg,#E0F2FE)] text-[var(--tl-trust-community-corroborated-text,#0369A1)] border border-[var(--tl-trust-community-corroborated-border,#7DD3FC)] font-semibold',
    colors: {
      bg: '#E0F2FE',
      border: '#7DD3FC',
      text: '#0369A1',
      cssVars: {
        bg: 'var(--tl-trust-community-corroborated-bg)',
        border: 'var(--tl-trust-community-corroborated-border)',
        text: 'var(--tl-trust-community-corroborated-text)',
      },
    },
  },
  unverified: {
    value: 'unverified',
    i18nKey: 'common.trust.unverified',
    label: {
      en: 'Unverified',
      bn: 'অযাচাইকৃত',
    },
    shortLabel: {
      en: 'Unverified',
      bn: 'অযাচাইকৃত',
    },
    description: {
      en: 'Not yet independently corroborated or confirmed by an L4 official verifier.',
      bn: 'এই তথ্যটি এখনো স্বতন্ত্রভাবে বা L4 যাচাইকারীর মাধ্যমে নিশ্চিত করা হয়নি।',
    },
    icon: 'help-circle',
    ariaRole: 'status',
    isOfficialAuthority: false,
    badgeClassName:
      'bg-[var(--tl-trust-unverified-bg,#F1F5F9)] text-[var(--tl-trust-unverified-text,#334155)] border border-dashed border-[var(--tl-trust-unverified-border,#94A3B8)] font-medium',
    colors: {
      bg: '#F1F5F9',
      border: '#94A3B8',
      text: '#334155',
      cssVars: {
        bg: 'var(--tl-trust-unverified-bg)',
        border: 'var(--tl-trust-unverified-border)',
        text: 'var(--tl-trust-unverified-text)',
      },
    },
  },
  outdated: {
    value: 'outdated',
    i18nKey: 'common.trust.outdated',
    label: {
      en: 'Outdated — Needs Update',
      bn: 'পুরোনো তথ্য — হালনাগাদ প্রয়োজন',
    },
    shortLabel: {
      en: 'Outdated',
      bn: 'পুরোনো',
    },
    description: {
      en: 'Past its freshness window or expiry date; verify locally before travel.',
      bn: 'তথ্যের সময়সীমা বা সতেজতা অতিক্রান্ত হয়েছে; ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন।',
    },
    icon: 'clock-alert',
    ariaRole: 'alert',
    isOfficialAuthority: false,
    badgeClassName:
      'bg-[var(--tl-trust-outdated-bg,#FEF2F2)] text-[var(--tl-trust-outdated-text,#991B1B)] border border-[var(--tl-trust-outdated-border,#FECACA)] font-semibold',
    colors: {
      bg: '#FEF2F2',
      border: '#FECACA',
      text: '#991B1B',
      cssVars: {
        bg: 'var(--tl-trust-outdated-bg)',
        border: 'var(--tl-trust-outdated-border)',
        text: 'var(--tl-trust-outdated-text)',
      },
    },
  },
  disputed: {
    value: 'disputed',
    i18nKey: 'common.trust.disputed',
    label: {
      en: 'Disputed Report',
      bn: 'বিতর্কিত প্রতিবেদন',
    },
    shortLabel: {
      en: 'Disputed',
      bn: 'বিতর্কিত',
    },
    description: {
      en: 'Conflicting reports or active verification challenge; compare dates and verify locally.',
      bn: 'পরস্পরবিরোধী তথ্য বা যাচাইয়ের আবেদন রয়েছে; তারিখ তুলনা করে স্থানীয়ভাবে যাচাই করুন।',
    },
    icon: 'alert-triangle',
    ariaRole: 'alert',
    isOfficialAuthority: false,
    badgeClassName:
      'bg-[var(--tl-trust-disputed-bg,#FFF7ED)] text-[var(--tl-trust-disputed-text,#9A3412)] border border-[var(--tl-trust-disputed-border,#FB923C)] font-semibold',
    colors: {
      bg: '#FFF7ED',
      border: '#FB923C',
      text: '#9A3412',
      cssVars: {
        bg: 'var(--tl-trust-disputed-bg)',
        border: 'var(--tl-trust-disputed-border)',
        text: 'var(--tl-trust-disputed-text)',
      },
    },
  },
};

export const OFFICIAL_ACCESS_STATUS_TOKENS: Readonly<
  Record<OfficialAccessStatus, OfficialAccessStatusToken>
> = {
  open: {
    value: 'open',
    i18nKey: 'notices.statuses.open',
    label: {
      en: 'Open',
      bn: 'খোলা',
    },
    icon: 'check-circle',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-access-open-bg,#ECFDF5)] text-[var(--tl-access-open-text,#065F46)] border border-[var(--tl-access-open-border,#059669)] font-bold',
    bannerClassName:
      'bg-[var(--tl-access-open-bg,#ECFDF5)] text-[var(--tl-access-open-text,#065F46)] border-2 border-[var(--tl-access-open-border,#059669)]',
    colors: {
      bg: '#ECFDF5',
      border: '#059669',
      text: '#065F46',
      cssVars: {
        bg: 'var(--tl-access-open-bg)',
        border: 'var(--tl-access-open-border)',
        text: 'var(--tl-access-open-text)',
      },
    },
  },
  permit_required: {
    value: 'permit_required',
    i18nKey: 'notices.statuses.permit_required',
    label: {
      en: 'Permit Required',
      bn: 'অনুমতিপত্র (পারমিট) প্রয়োজন',
    },
    icon: 'file-badge',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-access-permit-required-bg,#EFF6FF)] text-[var(--tl-access-permit-required-text,#1E40AF)] border border-[var(--tl-access-permit-required-border,#2563EB)] font-bold',
    bannerClassName:
      'bg-[var(--tl-access-permit-required-bg,#EFF6FF)] text-[var(--tl-access-permit-required-text,#1E40AF)] border-2 border-[var(--tl-access-permit-required-border,#2563EB)]',
    colors: {
      bg: '#EFF6FF',
      border: '#2563EB',
      text: '#1E40AF',
      cssVars: {
        bg: 'var(--tl-access-permit-required-bg)',
        border: 'var(--tl-access-permit-required-border)',
        text: 'var(--tl-access-permit-required-text)',
      },
    },
  },
  restricted: {
    value: 'restricted',
    i18nKey: 'notices.statuses.restricted',
    label: {
      en: 'Restricted',
      bn: 'সীমিত প্রবেশাধিকার',
    },
    icon: 'alert-triangle',
    ariaRole: 'alert',
    badgeClassName:
      'bg-[var(--tl-access-restricted-bg,#FFFBEB)] text-[var(--tl-access-restricted-text,#92400E)] border border-[var(--tl-access-restricted-border,#D97706)] font-bold',
    bannerClassName:
      'bg-[var(--tl-access-restricted-bg,#FFFBEB)] text-[var(--tl-access-restricted-text,#92400E)] border-2 border-[var(--tl-access-restricted-border,#D97706)]',
    colors: {
      bg: '#FFFBEB',
      border: '#D97706',
      text: '#92400E',
      cssVars: {
        bg: 'var(--tl-access-restricted-bg)',
        border: 'var(--tl-access-restricted-border)',
        text: 'var(--tl-access-restricted-text)',
      },
    },
  },
  seasonal_closure: {
    value: 'seasonal_closure',
    i18nKey: 'notices.statuses.seasonal_closure',
    label: {
      en: 'Seasonal Closure',
      bn: 'মৌসুমী বন্ধ',
    },
    icon: 'calendar-off',
    ariaRole: 'alert',
    badgeClassName:
      'bg-[var(--tl-access-seasonal-closure-bg,#FFF7ED)] text-[var(--tl-access-seasonal-closure-text,#9A3412)] border border-[var(--tl-access-seasonal-closure-border,#EA580C)] font-bold',
    bannerClassName:
      'bg-[var(--tl-access-seasonal-closure-bg,#FFF7ED)] text-[var(--tl-access-seasonal-closure-text,#9A3412)] border-2 border-[var(--tl-access-seasonal-closure-border,#EA580C)]',
    colors: {
      bg: '#FFF7ED',
      border: '#EA580C',
      text: '#9A3412',
      cssVars: {
        bg: 'var(--tl-access-seasonal-closure-bg)',
        border: 'var(--tl-access-seasonal-closure-border)',
        text: 'var(--tl-access-seasonal-closure-text)',
      },
    },
  },
  closed: {
    value: 'closed',
    i18nKey: 'notices.statuses.closed',
    label: {
      en: 'Closed',
      bn: 'বন্ধ',
    },
    icon: 'ban',
    ariaRole: 'alert',
    badgeClassName:
      'bg-[var(--tl-access-closed-bg,#FEF2F2)] text-[var(--tl-access-closed-text,#991B1B)] border border-[var(--tl-access-closed-border,#DC2626)] font-bold',
    bannerClassName:
      'bg-[var(--tl-access-closed-bg,#FEF2F2)] text-[var(--tl-access-closed-text,#991B1B)] border-2 border-[var(--tl-access-closed-border,#DC2626)]',
    colors: {
      bg: '#FEF2F2',
      border: '#DC2626',
      text: '#991B1B',
      cssVars: {
        bg: 'var(--tl-access-closed-bg)',
        border: 'var(--tl-access-closed-border)',
        text: 'var(--tl-access-closed-text)',
      },
    },
  },
  unverified: {
    value: 'unverified',
    i18nKey: 'notices.statuses.unverified',
    label: {
      en: 'Unverified',
      bn: 'অযাচাইকৃত',
    },
    icon: 'shield-question',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-access-unverified-bg,#F1F5F9)] text-[var(--tl-access-unverified-text,#334155)] border border-dashed border-[var(--tl-access-unverified-border,#475569)] font-bold',
    bannerClassName:
      'bg-[var(--tl-access-unverified-bg,#F1F5F9)] text-[var(--tl-access-unverified-text,#334155)] border-2 border-dashed border-[var(--tl-access-unverified-border,#475569)]',
    colors: {
      bg: '#F1F5F9',
      border: '#475569',
      text: '#334155',
      cssVars: {
        bg: 'var(--tl-access-unverified-bg)',
        border: 'var(--tl-access-unverified-border)',
        text: 'var(--tl-access-unverified-text)',
      },
    },
  },
};

export const AVAILABILITY_STATUS_TOKENS: Readonly<
  Record<AvailabilityStatus, AvailabilityStatusToken>
> = {
  available: {
    value: 'available',
    i18nKey: 'availability.statuses.available',
    label: {
      en: 'Available',
      bn: 'জায়গা খালি আছে',
    },
    icon: 'check-circle',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-availability-available-bg,#DCFCE7)] text-[var(--tl-availability-available-text,#166534)] border border-[var(--tl-availability-available-border,#16A34A)] font-semibold',
    colors: {
      bg: '#DCFCE7',
      border: '#16A34A',
      text: '#166534',
      cssVars: {
        bg: 'var(--tl-availability-available-bg)',
        border: 'var(--tl-availability-available-border)',
        text: 'var(--tl-availability-available-text)',
      },
    },
  },
  limited: {
    value: 'limited',
    i18nKey: 'availability.statuses.limited',
    label: {
      en: 'Limited Space',
      bn: 'সীমিত জায়গা',
    },
    icon: 'alert-triangle',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-availability-limited-bg,#FEF3C7)] text-[var(--tl-availability-limited-text,#92400E)] border border-[var(--tl-availability-limited-border,#D97706)] font-semibold',
    colors: {
      bg: '#FEF3C7',
      border: '#D97706',
      text: '#92400E',
      cssVars: {
        bg: 'var(--tl-availability-limited-bg)',
        border: 'var(--tl-availability-limited-border)',
        text: 'var(--tl-availability-limited-text)',
      },
    },
  },
  full: {
    value: 'full',
    i18nKey: 'availability.statuses.full',
    label: {
      en: 'Full',
      bn: 'পূর্ণ',
    },
    icon: 'ban',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-availability-full-bg,#FEE2E2)] text-[var(--tl-availability-full-text,#991B1B)] border border-[var(--tl-availability-full-border,#DC2626)] font-semibold',
    colors: {
      bg: '#FEE2E2',
      border: '#DC2626',
      text: '#991B1B',
      cssVars: {
        bg: 'var(--tl-availability-full-bg)',
        border: 'var(--tl-availability-full-border)',
        text: 'var(--tl-availability-full-text)',
      },
    },
  },
  closed: {
    value: 'closed',
    i18nKey: 'availability.statuses.closed',
    label: {
      en: 'Closed',
      bn: 'বন্ধ',
    },
    icon: 'ban',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-availability-closed-bg,#F1F5F9)] text-[var(--tl-availability-closed-text,#1E293B)] border border-[var(--tl-availability-closed-border,#475569)] font-semibold',
    colors: {
      bg: '#F1F5F9',
      border: '#475569',
      text: '#1E293B',
      cssVars: {
        bg: 'var(--tl-availability-closed-bg)',
        border: 'var(--tl-availability-closed-border)',
        text: 'var(--tl-availability-closed-text)',
      },
    },
  },
  unknown: {
    value: 'unknown',
    i18nKey: 'availability.statuses.unknown',
    label: {
      en: 'Unknown',
      bn: 'অজানা',
    },
    icon: 'help-circle',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-availability-unknown-bg,#F8FAFC)] text-[var(--tl-availability-unknown-text,#475569)] border border-[var(--tl-availability-unknown-border,#94A3B8)] font-medium',
    colors: {
      bg: '#F8FAFC',
      border: '#94A3B8',
      text: '#475569',
      cssVars: {
        bg: 'var(--tl-availability-unknown-bg)',
        border: 'var(--tl-availability-unknown-border)',
        text: 'var(--tl-availability-unknown-text)',
      },
    },
  },
};

export const FRESHNESS_STATE_TOKENS: Readonly<Record<FreshnessState, FreshnessStateToken>> = {
  fresh: {
    value: 'fresh',
    i18nKey: 'availability.freshness.fresh',
    label: {
      en: 'Fresh',
      bn: 'সাম্প্রতিক',
    },
    icon: 'clock',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-freshness-fresh-bg,#ECFDF5)] text-[var(--tl-freshness-fresh-text,#065F46)] border border-[var(--tl-freshness-fresh-border,#A7F3D0)] font-medium',
    colors: {
      bg: '#ECFDF5',
      border: '#A7F3D0',
      text: '#065F46',
      cssVars: {
        bg: 'var(--tl-freshness-fresh-bg)',
        border: 'var(--tl-freshness-fresh-border)',
        text: 'var(--tl-freshness-fresh-text)',
      },
    },
  },
  aging: {
    value: 'aging',
    i18nKey: 'availability.freshness.aging',
    label: {
      en: 'Aging — Verify soon',
      bn: 'পুরোনো হচ্ছে — শীঘ্রই যাচাই করুন',
    },
    icon: 'clock-alert',
    ariaRole: 'status',
    badgeClassName:
      'bg-[var(--tl-freshness-aging-bg,#FFFBEB)] text-[var(--tl-freshness-aging-text,#92400E)] border border-[var(--tl-freshness-aging-border,#FDE68A)] font-semibold',
    colors: {
      bg: '#FFFBEB',
      border: '#FDE68A',
      text: '#92400E',
      cssVars: {
        bg: 'var(--tl-freshness-aging-bg)',
        border: 'var(--tl-freshness-aging-border)',
        text: 'var(--tl-freshness-aging-text)',
      },
    },
  },
  stale: {
    value: 'stale',
    i18nKey: 'common.trust.outdated',
    label: {
      en: 'Outdated — Needs Update',
      bn: 'পুরোনো তথ্য — হালনাগাদ প্রয়োজন',
    },
    icon: 'alert-triangle',
    ariaRole: 'alert',
    badgeClassName:
      'bg-[var(--tl-freshness-stale-bg,#FEF2F2)] text-[var(--tl-freshness-stale-text,#991B1B)] border border-[var(--tl-freshness-stale-border,#FECACA)] font-semibold',
    colors: {
      bg: '#FEF2F2',
      border: '#FECACA',
      text: '#991B1B',
      cssVars: {
        bg: 'var(--tl-freshness-stale-bg)',
        border: 'var(--tl-freshness-stale-border)',
        text: 'var(--tl-freshness-stale-text)',
      },
    },
  },
};

export const MODERATION_STATUS_TOKENS: Readonly<Record<ModerationStatus, ModerationStatusToken>> = {
  published: {
    value: 'published',
    label: {
      en: 'Published',
      bn: 'প্রকাশিত',
    },
    icon: 'check-circle',
    ariaRole: 'status',
    publicVisible: true,
    freezesVoting: false,
    badgeClassName:
      'bg-[var(--tl-mod-published-bg,#ECFDF5)] text-[var(--tl-mod-published-text,#065F46)] border border-[var(--tl-mod-published-border,#A7F3D0)] font-medium',
    colors: {
      bg: '#ECFDF5',
      border: '#A7F3D0',
      text: '#065F46',
      cssVars: {
        bg: 'var(--tl-mod-published-bg)',
        border: 'var(--tl-mod-published-border)',
        text: 'var(--tl-mod-published-text)',
      },
    },
  },
  withheld_review: {
    value: 'withheld_review',
    label: {
      en: 'Held for Safety Review',
      bn: 'নিরাপত্তা পর্যালোচনার জন্য স্থগিত',
    },
    icon: 'lock',
    ariaRole: 'alert',
    publicVisible: false,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-withheld-bg,#FAF5FF)] text-[var(--tl-mod-withheld-text,#581C87)] border border-[var(--tl-mod-withheld-border,#9333EA)] font-semibold',
    colors: {
      bg: '#FAF5FF',
      border: '#9333EA',
      text: '#581C87',
      cssVars: {
        bg: 'var(--tl-mod-withheld-bg)',
        border: 'var(--tl-mod-withheld-border)',
        text: 'var(--tl-mod-withheld-text)',
      },
    },
  },
  under_review: {
    value: 'under_review',
    label: {
      en: 'Under Review (Withheld)',
      bn: 'পর্যালোচনাধীন (গোপন রাখা হয়েছে)',
    },
    icon: 'lock',
    ariaRole: 'alert',
    publicVisible: false,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-withheld-bg,#FAF5FF)] text-[var(--tl-mod-withheld-text,#581C87)] border border-[var(--tl-mod-withheld-border,#9333EA)] font-semibold',
    colors: {
      bg: '#FAF5FF',
      border: '#9333EA',
      text: '#581C87',
      cssVars: {
        bg: 'var(--tl-mod-withheld-bg)',
        border: 'var(--tl-mod-withheld-border)',
        text: 'var(--tl-mod-withheld-text)',
      },
    },
  },
  flagged: {
    value: 'flagged',
    label: {
      en: 'Flagged — Voting Paused',
      bn: 'রিপোর্টকৃত — ভোটদান স্থগিত',
    },
    icon: 'alert-triangle',
    ariaRole: 'alert',
    publicVisible: true,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-flagged-bg,#FFF7ED)] text-[var(--tl-mod-flagged-text,#9A3412)] border border-[var(--tl-mod-flagged-border,#FB923C)] font-semibold',
    colors: {
      bg: '#FFF7ED',
      border: '#FB923C',
      text: '#9A3412',
      cssVars: {
        bg: 'var(--tl-mod-flagged-bg)',
        border: 'var(--tl-mod-flagged-border)',
        text: 'var(--tl-mod-flagged-text)',
      },
    },
  },
  restricted: {
    value: 'restricted',
    label: {
      en: 'Moderator-Sanitized Summary',
      bn: 'মডারেটর-সংক্ষিপ্ত নিরাপত্তা তথ্য',
    },
    icon: 'shield-alert',
    ariaRole: 'note',
    publicVisible: true,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-restricted-bg,#F8FAFC)] text-[var(--tl-mod-restricted-text,#334155)] border border-[var(--tl-mod-restricted-border,#94A3B8)] font-semibold',
    colors: {
      bg: '#F8FAFC',
      border: '#94A3B8',
      text: '#334155',
      cssVars: {
        bg: 'var(--tl-mod-restricted-bg)',
        border: 'var(--tl-mod-restricted-border)',
        text: 'var(--tl-mod-restricted-text)',
      },
    },
  },
  hidden: {
    value: 'hidden',
    label: {
      en: 'Hidden',
      bn: 'গোপনকৃত',
    },
    icon: 'eye-off',
    ariaRole: 'status',
    publicVisible: false,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-hidden-bg,#F1F5F9)] text-[var(--tl-mod-hidden-text,#334155)] border border-[var(--tl-mod-hidden-border,#64748B)] font-medium',
    colors: {
      bg: '#F1F5F9',
      border: '#64748B',
      text: '#334155',
      cssVars: {
        bg: 'var(--tl-mod-hidden-bg)',
        border: 'var(--tl-mod-hidden-border)',
        text: 'var(--tl-mod-hidden-text)',
      },
    },
  },
  removed: {
    value: 'removed',
    label: {
      en: 'Removed',
      bn: 'অপসারিত',
    },
    icon: 'ban',
    ariaRole: 'status',
    publicVisible: false,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-removed-bg,#FEF2F2)] text-[var(--tl-mod-removed-text,#991B1B)] border border-[var(--tl-mod-removed-border,#FCA5A5)] font-medium',
    colors: {
      bg: '#FEF2F2',
      border: '#FCA5A5',
      text: '#991B1B',
      cssVars: {
        bg: 'var(--tl-mod-removed-bg)',
        border: 'var(--tl-mod-removed-border)',
        text: 'var(--tl-mod-removed-text)',
      },
    },
  },
  archived: {
    value: 'archived',
    label: {
      en: 'Archived (Historical)',
      bn: 'আর্কাইভকৃত (পূর্ববর্তী)',
    },
    icon: 'archive',
    ariaRole: 'note',
    publicVisible: false,
    freezesVoting: true,
    badgeClassName:
      'bg-[var(--tl-mod-archived-bg,#F1F5F9)] text-[var(--tl-mod-archived-text,#475569)] border border-[var(--tl-mod-archived-border,#CBD5E1)] font-medium',
    colors: {
      bg: '#F1F5F9',
      border: '#CBD5E1',
      text: '#475569',
      cssVars: {
        bg: 'var(--tl-mod-archived-bg)',
        border: 'var(--tl-mod-archived-border)',
        text: 'var(--tl-mod-archived-text)',
      },
    },
  },
};

export const VERIFICATION_TIER_TOKENS: Readonly<Record<VerificationTier, VerificationTierToken>> = {
  L0: {
    value: 'L0',
    i18nKey: 'common.tiers.L0',
    label: { en: 'L0 Public Visitor', bn: 'L0 সাধারণ দর্শনার্থী' },
    shortLabel: { en: 'L0 Public', bn: 'L0 সাধারণ' },
    badgeClassName:
      'bg-[var(--tl-tier-l0-bg,#F1F5F9)] text-[var(--tl-tier-l0-text,#475569)] border border-[var(--tl-tier-l0-border,#CBD5E1)]',
    colors: {
      bg: '#F1F5F9',
      border: '#CBD5E1',
      text: '#475569',
      cssVars: {
        bg: 'var(--tl-tier-l0-bg)',
        border: 'var(--tl-tier-l0-border)',
        text: 'var(--tl-tier-l0-text)',
      },
    },
  },
  L1: {
    value: 'L1',
    i18nKey: 'common.tiers.L1',
    label: { en: 'L1 Verified Account', bn: 'L1 যাচাইকৃত অ্যাকাউন্ট' },
    shortLabel: { en: 'L1 Verified', bn: 'L1 যাচাইকৃত' },
    badgeClassName:
      'bg-[var(--tl-tier-l1-bg,#F1F5F9)] text-[var(--tl-tier-l1-text,#334155)] border border-[var(--tl-tier-l1-border,#94A3B8)]',
    colors: {
      bg: '#F1F5F9',
      border: '#94A3B8',
      text: '#334155',
      cssVars: {
        bg: 'var(--tl-tier-l1-bg)',
        border: 'var(--tl-tier-l1-border)',
        text: 'var(--tl-tier-l1-text)',
      },
    },
  },
  L2: {
    value: 'L2',
    i18nKey: 'common.tiers.L2',
    label: { en: 'L2 Verified Contributor', bn: 'L2 যাচাইকৃত অবদানকারী' },
    shortLabel: { en: 'L2 Contributor', bn: 'L2 অবদানকারী' },
    badgeClassName:
      'bg-[var(--tl-tier-l2-bg,#E0F2FE)] text-[var(--tl-tier-l2-text,#0369A1)] border border-[var(--tl-tier-l2-border,#7DD3FC)]',
    colors: {
      bg: '#E0F2FE',
      border: '#7DD3FC',
      text: '#0369A1',
      cssVars: {
        bg: 'var(--tl-tier-l2-bg)',
        border: 'var(--tl-tier-l2-border)',
        text: 'var(--tl-tier-l2-text)',
      },
    },
  },
  L3: {
    value: 'L3',
    i18nKey: 'common.tiers.L3',
    label: { en: 'L3 Verified Provider', bn: 'L3 যাচাইকৃত সেবাদাতা' },
    shortLabel: { en: 'L3 Provider', bn: 'L3 সেবাদাতা' },
    badgeClassName:
      'bg-[var(--tl-tier-l3-bg,#DCFCE7)] text-[var(--tl-tier-l3-text,#15803D)] border border-[var(--tl-tier-l3-border,#86EFAC)]',
    colors: {
      bg: '#DCFCE7',
      border: '#86EFAC',
      text: '#15803D',
      cssVars: {
        bg: 'var(--tl-tier-l3-bg)',
        border: 'var(--tl-tier-l3-border)',
        text: 'var(--tl-tier-l3-text)',
      },
    },
  },
  L4: {
    value: 'L4',
    i18nKey: 'common.tiers.L4',
    label: { en: 'L4 Authorised Notice Verifier', bn: 'L4 অনুমোদিত নোটিশ যাচাইকারী' },
    shortLabel: { en: 'L4 Official', bn: 'L4 অনুমোদিত' },
    badgeClassName:
      'bg-[var(--tl-tier-l4-bg,#1E293B)] text-[var(--tl-tier-l4-text,#FFFFFF)] border border-[var(--tl-tier-l4-border,#0F172A)] font-bold',
    colors: {
      bg: '#1E293B',
      border: '#0F172A',
      text: '#FFFFFF',
      cssVars: {
        bg: 'var(--tl-tier-l4-bg)',
        border: 'var(--tl-tier-l4-border)',
        text: 'var(--tl-tier-l4-text)',
      },
    },
  },
};

export const OFFLINE_WARNING_COPY = {
  i18nKey: 'common.trust.cached_not_live',
  message: {
    en: 'Cached Offline Notice — Verify Locally Before Travel',
    bn: 'অফলাইনে সংরক্ষিত নোটিশ — ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন',
  },
  shortLabel: {
    en: 'Cached Offline',
    bn: 'সংরক্ষিত (অফলাইন)',
  },
  colors: {
    bg: '#FEF3C7',
    border: '#D97706',
    text: '#78350F',
  },
  className:
    'bg-[var(--tl-offline-bg,#FEF3C7)] text-[var(--tl-offline-text,#78350F)] border border-[var(--tl-offline-border,#D97706)]',
} as const;

export const SAFETY_DISCLAIMER_COPY = {
  i18nKey: 'common.trust.route_not_permission',
  message: {
    en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
    bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
  },
  shortLabel: {
    en: 'Route ≠ Permission',
    bn: 'রুট মানেই অনুমতি নয়',
  },
  colors: {
    bg: '#FFFBEB',
    border: '#D97706',
    text: '#92400E',
  },
  className:
    'bg-[var(--tl-safety-bg,#FFFBEB)] text-[var(--tl-safety-text,#92400E)] border border-[var(--tl-safety-border,#D97706)]',
} as const;

export const TYPOGRAPHY_TOKENS = {
  fontFamily: {
    en: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    bn: "'Noto Sans Bengali', 'Hind Siliguri', 'SolaimanLipi', system-ui, sans-serif",
    mono: "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace",
  },
  banglaMinLineHeight: 1.65,
  banglaBodyClassName: 'font-[var(--tl-font-sans-bn)] leading-[1.65]',
  bilingualClassName: 'tl-font-bilingual',
} as const;

export const TOUCH_TARGET_TOKENS = {
  minPx: 44,
  className: 'min-h-[44px] min-w-[44px]',
} as const;
