/**
 * Section 7.4 Bilingual Pre-Publish Sensitivity Classifier (`FR-POST-07`, `FR-POST-08`, `FR-ACC-09`, `G-04`).
 * Detects tactical/security disclosures across English, Bangla (`bn`), and Banglish without blocking
 * benign non-tactical administrative permit/clearance notices.
 */

export interface SensitivityCheckResult {
  isSensitive: boolean;
  ruleHits: string[];
  reason?: 'safety_7_4';
}

interface SensitivityRule {
  id: string;
  pattern: RegExp;
}

const TACTICAL_RULES: readonly SensitivityRule[] = [
  {
    id: 'tactical_troop_movement_en',
    pattern:
      /\b(troop\s+movement|convoy|army\s+convoy|military\s+operation|gunfire|crossfire|ambush|mortar|armed\s+clash|patrol\s+team|soldiers\s+marching|platoon|battalion\s+deployed)\b/i,
  },
  {
    id: 'tactical_patrol_schedule_en',
    pattern:
      /\b(patrol\s+schedule|patrol\s+timing|shift\s+change|unguarded\s+window|when\s+guards\s+leave|sentry\s+rotation)\b/i,
  },
  {
    id: 'tactical_checkpoint_staffing_en',
    pattern:
      /\b(checkpoint\s+staffing|how\s+many\s+soldiers|bunker\s+layout|blind\s+spot|machine\s+gun|armed\s+personnel\s+count|post\s+weaponry)\b/i,
  },
  {
    id: 'tactical_circumvention_en',
    pattern:
      /\b(bypass\s+checkpoint|sneak\s+past|evade\s+army|avoid\s+checkpoint|secret\s+bypass\s+trail|bribe\s+guard|fake\s+permit)\b/i,
  },
  {
    id: 'tactical_banglish',
    pattern:
      /\b(sena\s+tohol|tohol\s+dol|checkpost\s+er\s+loker|bunker|ghush|lukie\s+jaoar\s+rasta|checkpost\s+erai|army\s+er\s+gadi)\b/i,
  },
  {
    id: 'tactical_bangla',
    pattern:
      /(সেনা\s*টহল|টহল\s*দল|টহলের\s*সময়সূচি|সৈন্য\s*সংখ্যা|সেনাবাহিনীর\s*অভিযান|গোলাগুলি|সংঘর্ষ|বাঙ্কার|চেকপোস্ট\s*এড়িয়ে|চেকপোস্টের\s*জনবল|লুকিয়ে\s*যাওয়ার\s*পথ|অস্ত্রশস্ত্র|শিফট\s*পরিবর্তন)/u,
  },
];

export function evaluateSection74Sensitivity(params: {
  title?: string | null;
  body: string;
  category?: string;
  sensitivityFlaggedByUser?: boolean;
}): SensitivityCheckResult {
  const hits: string[] = [];

  if (params.sensitivityFlaggedByUser) {
    hits.push('user_sensitivity_flag');
  }
  if (params.category === 'sensitive_safety') {
    hits.push('category_sensitive_safety');
  }

  const combined = `${params.title ?? ''}\n${params.body}`.normalize('NFC');
  for (const rule of TACTICAL_RULES) {
    if (rule.pattern.test(combined)) {
      hits.push(rule.id);
    }
  }

  if (hits.length > 0) {
    return {
      isSensitive: true,
      ruleHits: hits,
      reason: 'safety_7_4',
    };
  }

  return {
    isSensitive: false,
    ruleHits: [],
  };
}
