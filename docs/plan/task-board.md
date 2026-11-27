# TrailLink Master Task Board

**Active Target:** **Gate G1 (HUMAN)** — Wave 0 & Wave 1 complete, awaiting human approval before Wave 2.

## Wave 0: Setup

| ID | Agent | Task | Depends on | Status | Handoff |
| --- | --- | --- | --- | --- | --- |
| T-001 | A1 | Build FR register and user stories from PRD v0.2 | none | done | `/docs/handoffs/T-001.md` |
| T-002 | A0 | Create task board, branch rules and handoff template | none | done | `/docs/handoffs/T-002.md` |
| T-003 | A18 | Scaffold repository, linting and CI skeleton | none | done | `/docs/handoffs/T-003.md` |

## Wave 1: Contracts

| ID | Agent | Task | Depends on | Status | Handoff |
| --- | --- | --- | --- | --- | --- |
| T-101 | A2 | Architecture overview, ADR-001 stack, ADR-002 sync approach | T-001 | done | `/docs/handoffs/T-101.md` |
| T-102 | A3 | Logical schema and ERD for all core entities | T-001 | done | `/docs/handoffs/T-102.md` |
| T-103 | A2 | OpenAPI contract for all endpoint groups | T-101, T-102 | done | `/docs/handoffs/T-103.md` |
| T-104 | A5 | Permission matrix: levels L0 to L4 against roles | T-001 | done | `/docs/handoffs/T-104.md` |
| T-105 | A12 | Trust policy: labels, freshness windows, sensitive-content rules, moderation states | T-001 | done | `/docs/handoffs/T-105.md` |
| T-106 | A6 | Flows and screen specs, including the destination page | T-001 | done | `/docs/handoffs/T-106.md` |
| T-107 | A17 | Threat model and abuse cases | T-101 | done | `/docs/handoffs/T-107.md` |
| T-108 | A13 | Offline and sync contract: cache scope, idempotency keys, conflict rules | T-001 / T-101 | done | `/docs/handoffs/T-108.md` |
| T-109 | A10 | Anonymous voting identity and abuse-control design | T-101 | done | `/docs/handoffs/T-109.md` |
| T-110 | A14 | Localisation spec: string keys, bilingual names, transliteration | T-001 | done | `/docs/handoffs/T-110.md` |

## Wave 1 Cross-Reviews

| Review | Reviewer | Scope | Status | Output |
| --- | --- | --- | --- | --- |
| Security & Privacy | A17 | `T-104`, `T-109`, `T-102`, `T-108` | done (blockers resolved in `T-102`) | `/docs/security/wave1-review.md` |
| Trust & Safety | A12 | `T-102`, `T-103`, `T-106`, `T-108`, `T-109` | done (`H-01`/`M-02`/`M-03`/`M-04` resolved) | `/docs/policy/wave1-trust-review.md` |

## Gates

| Gate | Target | Status | Notes |
| --- | --- | --- | --- |
| G1 Contracts | End of Wave 1 | awaiting_human | Gate G1 packet ready in `/docs/plan/gate-g1-readiness.md` |
| G2 Release | End of Wave 5 | pending | Human owner approves release readiness report (T-507) |
