# Rejected migrations

Files here are **not** migrations. The Supabase CLI reads only `supabase/migrations/`, so nothing in this folder is
ever applied by `supabase db push`, `migration up` or a rehearsal chain. Do not move a file back without a new plan
and the Owner's decision.

| File | Status | Replaced by | Why rejected |
|---|---|---|---|
| `20261005004000_private_teacher_collaboration.sql` | Local candidate, **never applied** (staging `mhumbczqrzutdnraafhs` read-only `list_migrations` on 2026-12-03: 55 migrations up to `20261203062431`, no `20261005004000`). | `supabase/migrations/20261203141401_entitlements_and_cohorts.sql` (F0+LC0, plan `plans/active/2026-12-04-f0-lc0-entitlements-cohorts.md`). | It kept its own enrolment table, which contradicts the F0 decision of one entitlement record; its handler did not check the `teacher_sharing` consent; and, left in the folder with an older timestamp, it broke rebuilding the chain in timestamp order (QC finding B-1, 2026-12-03). |

`tests/teacher-collaboration-rehearsal.cjs` still replays the file from here as historical evidence of its design;
that rehearsal is not proof that it may be applied.
