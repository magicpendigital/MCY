-- W2 (Owner 28/11, plan plans/active/2026-11-28-owner-workspace-w2.md, Q5): the Owner's "Giảng viên" tab lists the teachers
-- and the pending teacher invitations in one read.
--  * Teachers: everyone holding a global teacher role assignment (any status) or a teacher profile, with the public name, a masked
--    email (first character and the domain only; the full address never leaves the database), whether the email is verified,
--    whether the profile and the role are active now, and counts of the teacher's own lessons, courses and versions waiting for review.
--  * Pending invitations: hashed addresses only exist on the server, so only the creation time, expiry and delivery state are shown.
-- Read-only, no learner data, no new table. Expand-only. security definer, empty search_path, EXECUTE for service_role only;
-- the actor is re-checked inside (verified, active Owner).

create function public.mcy_owner_teacher_roster(p_actor_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return jsonb_build_object(
    'teachers', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'label', t.public_name,
        'email_masked', case when u.email is null or position('@' in u.email) < 2 then null
          else left(u.email, 1) || '***@' || split_part(u.email, '@', 2) end,
        'verified', u.email_confirmed_at is not null,
        'profile_active', coalesce(t.active, false),
        'role_active', exists (select 1 from private.role_assignments a where a.user_id = p.user_id and a.role = 'teacher' and a.scope_type = 'global'
          and a.status = 'active' and a.starts_at <= clock_timestamp() and (a.ends_at is null or a.ends_at > clock_timestamp())),
        'since', (select min(a.starts_at) from private.role_assignments a where a.user_id = p.user_id and a.role = 'teacher' and a.scope_type = 'global'),
        'lessons', (select count(*) from private.mcy_content_items i where i.author_kind = 'teacher' and i.author_id = p.user_id and i.kind = 'video_lesson'),
        'courses', (select count(*) from private.mcy_content_items i where i.author_kind = 'teacher' and i.author_id = p.user_id and i.kind = 'course_group'),
        'waiting', (select count(*) from private.mcy_content_items i
          join lateral (select x.content_hash, x.status from private.mcy_content_versions x where x.item_id = i.item_id order by x.seq desc limit 1) v on true
          left join private.mcy_content_review_states s on s.candidate_id = i.item_id and s.content_version = v.content_hash
          where i.author_kind = 'teacher' and i.author_id = p.user_id and v.status = 'submitted' and coalesce(s.decision, 'pending') = 'pending'))
        order by t.public_name nulls last, p.user_id)
      from (select distinct x.user_id from (
          select a.user_id from private.role_assignments a where a.role = 'teacher' and a.scope_type = 'global'
          union select t0.user_id from public.teachers t0) x limit 200) p
      join auth.users u on u.id = p.user_id
      left join public.teachers t on t.user_id = p.user_id), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('created_at', i.created_at, 'expires_at', i.expires_at,
        'expired', i.expires_at <= clock_timestamp(), 'delivery_state', i.delivery_state) order by i.created_at desc)
      from (select * from private.workspace_invites w where w.role = 'teacher' and w.scope_type = 'global' and w.accepted_at is null
        and w.created_at > clock_timestamp() - interval '30 days' order by w.created_at desc limit 50) i), '[]'::jsonb));
end $$;

revoke all on function public.mcy_owner_teacher_roster(uuid) from public, anon, authenticated;
grant execute on function public.mcy_owner_teacher_roster(uuid) to service_role;
