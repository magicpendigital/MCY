// LC3d rehearsal scaffolding: the staging chain the LC3 rehearsal replays (tests/teacher-deletion-rehearsal.cjs), through the applied
// LC3 file 20261210163215 and its C1 fix 20261211040058, so the LC3d migrations are rehearsed on exactly that state. Evidence only.
const { read, newDb, aiChainFirst, stagingConsentAcl } = require('./pglite-chain.cjs');

const later = ['20261023171210_delete_my_account.sql', '20261102173348_reading_publication.sql', '20261102173513_add_glute_body_region.sql',
  '20261108111116_content_foundation.sql', '20261108162119_content_display.sql', '20261109022545_content_publication.sql',
  '20261110175347_content_snapshot_screens.sql', '20261127031613_teacher_control_plane_rpcs.sql', '20261127072022_teacher_invite_account_kind.sql',
  '20261128030007_teacher_course_groups.sql', '20261128043923_teacher_content_tracking.sql', '20261128053426_content_review_shares.sql',
  '20261128190142_owner_teacher_roster.sql', '20261129152639_transfer_content_to_teacher.sql', '20261129153526_teacher_profiles.sql',
  '20261129153729_transfer_reading_units.sql', '20261129161719_teacher_certificates.sql', '20261130015023_teacher_course_guidance.sql',
  '20261130021317_teacher_reading_units.sql', '20261130030511_invite_open_count.sql', '20261130030555_practice_entries.sql',
  '20261130030610_wellbeing_consent_0_2.sql', '20261130065700_course_expert_review.sql', '20261130140259_teacher_public_pages.sql',
  '20261130161223_teacher_portraits.sql', '20261130173337_account_sync.sql', '20261201025248_content_review_limit_50.sql',
  '20261201044104_saved_lessons_by_account.sql', '20261201095044_teacher_profile_save_send.sql', '20261202163418_teacher_certificates_public.sql',
  '20261203062431_teacher_consent_versions_1203.sql', '20261203141401_entitlements_and_cohorts.sql'];
const aiChain = [aiChainFirst, '20261205111355_ai_providers_and_budget.sql', '20261205111434_ai_free_tier_test_consent.sql',
  '20261205111538_ai_layer2_catalog.sql', '20261205111626_ai_free_text_consent.sql'];
const applied = ['20261208172747_early_access_programs.sql', '20261208172917_user_feedback.sql', '20261209015848_owner_contact_copy_audit.sql',
  '20261210014754_early_access_leaver_contact_hidden.sql', '20261210014845_owner_contact_copy_log_viewer.sql',
  '20261210105118_lc2_teacher_proposals.sql', '20261210105531_lc1a_notifications.sql',
  '20261210163215_teacher_deletion_requests.sql', '20261211040058_lc3_execute_lock_timeout.sql'];

// withLc3 false stops before 20261210163215 (to prove the LC3d guards refuse a database without LC3).
async function lc3Db(withLc3 = true) {
  const d = await newDb();
  for (const f of later) await d.exec(read(f));
  for (const schema of ['public', 'private']) {
    await d.exec(`alter default privileges in schema ${schema} grant all on functions to anon, authenticated, service_role;`);
    await d.exec(`alter default privileges in schema ${schema} grant all on tables to anon, authenticated, service_role;`);
  }
  await stagingConsentAcl(d);
  for (const f of aiChain) await d.exec(read(f));
  await d.exec('alter table auth.users add column if not exists is_anonymous boolean not null default false;');
  for (const f of applied) if (withLc3 || !/^2026121(0163215|1040058)_/.test(f)) await d.exec(read(f));
  return d;
}
lc3Db.bare = () => lc3Db(false);
module.exports = { lc3Db, read };
