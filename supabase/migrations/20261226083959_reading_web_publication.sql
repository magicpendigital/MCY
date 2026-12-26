-- Reading lessons on the public web (plan plans/active/2026-12-25-bai-doc-web.md, step 3; Owner "Duyệt theo đề xuất" 25/12/2026,
-- boards BD-1..BD-4). APPLIED to staging mhumbczqrzutdnraafhs on 26/12/2026 on the Owner's request (remote version 20261226083959; apply
-- content md5 cf160582af5730fcc8c3156e5c41c329 before this header edit), never `supabase db push`. Expand-only.
--
--   * private.mcy_reading_publication gets a second switch, web_visible (default off), dated by web_updated_at. Switching the app off
--     switches the web off (trigger), so the web decision never outlives the app decision it was made on. A later review hides the
--     page until the Owner switches it on again, as in the app.
--   * The web switch belongs to the lesson: when the app switch of one version changes, or its web switch is set, the other versions
--     leave the web, so an older page cannot return by itself when a newer version is switched off.
--   * A teacher's withdrawal (of B, or of A) also switches their pages off. Like content removed from the app, a page comes back only
--     through the Owner's switch, never by agreeing again.
--   * A unit may be on the web only while ALL of these hold, evaluated live on every read (nothing to re-sync after a withdrawal,
--     a role change or an account deletion): web switch on, app switch on (both set after the latest review), approved at that exact
--     version, written by an active teacher with a public name, and that teacher's part B in force on an agreement text that has the
--     web reading clause.
--   * public.mcy_reading_publication_set_web (Owner only) and public.mcy_reading_web_state (Owner only) serve the Owner screen;
--     public.mcy_reading_web_allowed (no actor: it returns only what the public pages show) serves the Edge function reading-web.
--     All three: security definer, empty search_path, EXECUTE for service_role only.
--   * Teacher agreement version 'teacher-media-0.2' (one added part B paragraph, Owner 25/12) becomes current: teachers who agreed
--     to 0.1 are asked again (status needs_reagree). Staging had no agreement rows on 25/12, so nobody has to re-sign there.
--     Rollout: apply this, deploy teacher-control-plane (and the other Edge functions that import the agreement contract),
--     owner-control-plane and reading-web, then publish the web build, in one sitting: between apply and deploy the old Edge
--     answers agreement actions with agreement_text_unavailable (503).

do $pre$
begin
  if pg_catalog.to_regclass('private.mcy_reading_publication') is null or pg_catalog.to_regclass('private.mcy_teacher_agreement_versions') is null
     or pg_catalog.to_regprocedure('private.mcy_teacher_agreement_is_teacher(uuid)') is null
     or pg_catalog.to_regprocedure('private.mcy_content_review_actor(uuid)') is null
     or pg_catalog.to_regprocedure('private.mcy_content_review_validate(jsonb)') is null
     or pg_catalog.to_regclass('private.mcy_content_versions') is null or pg_catalog.to_regclass('private.mcy_teacher_agreements') is null then
    raise exception 'reading_web_drift: a required object is missing' using errcode = '55000';
  end if;
  if exists (select 1 from pg_catalog.pg_attribute a where a.attrelid = 'private.mcy_reading_publication'::regclass
      and a.attname = 'web_visible' and not a.attisdropped) then
    raise exception 'reading_web_drift: the web switch already exists' using errcode = '55000';
  end if;
  if (select c.version_id from private.mcy_teacher_agreement_current c where c.singleton) is distinct from 'teacher-media-0.1' then
    raise exception 'reading_web_drift: the current agreement version is not teacher-media-0.1' using errcode = '55000';
  end if;
end
$pre$;

-- 1. The web switch.
alter table private.mcy_reading_publication
  add column web_visible boolean not null default false,
  add column web_updated_at timestamptz,
  add column web_withdrawn_at timestamptz; -- set when a teacher's withdrawal took a page down; cleared when it is switched on again

create function private.mcy_reading_publication_web_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.visible then new.web_visible := false; end if;
  if new.web_visible then new.web_withdrawn_at := null; end if;
  return new;
end $$;
create trigger mcy_reading_publication_web_guard before insert or update on private.mcy_reading_publication
  for each row execute function private.mcy_reading_publication_web_guard();

create function private.mcy_reading_publication_web_one_version() returns trigger language plpgsql set search_path = '' as $$
declare changed boolean;
begin
  if tg_op = 'INSERT' then changed := new.visible; else changed := old.visible is distinct from new.visible; end if;
  if changed then
    update private.mcy_reading_publication p set web_visible = false
      where p.candidate_id = new.candidate_id and p.content_version <> new.content_version and p.web_visible;
  end if;
  return null;
end $$;
create trigger mcy_reading_publication_web_one_version after insert or update on private.mcy_reading_publication
  for each row execute function private.mcy_reading_publication_web_one_version();

-- No filter on web_visible: the update must wait for a set_web that holds the row, then switch it off.
create function private.mcy_reading_web_after_withdraw() returns trigger language plpgsql set search_path = '' as $$
begin
  update private.mcy_reading_publication p set web_visible = false,
      web_withdrawn_at = case when p.web_visible then pg_catalog.clock_timestamp() else p.web_withdrawn_at end
    from private.mcy_content_items i
    where i.item_id = p.candidate_id and i.kind = 'reading_unit' and i.author_id = new.user_id;
  return null;
end $$;
create trigger mcy_reading_web_after_withdraw after insert on private.mcy_teacher_agreements
  for each row when (new.event_kind = 'withdraw' or not new.part_b) execute function private.mcy_reading_web_after_withdraw();

alter table private.mcy_reading_publication_events drop constraint mcy_reading_publication_events_kind_check;
alter table private.mcy_reading_publication_events add constraint mcy_reading_publication_events_kind_check
  check (kind in ('unit', 'default', 'web'));

-- 2. Agreement 0.2.
alter table private.mcy_teacher_agreement_versions add column web_reading_clause boolean not null default false;
insert into private.mcy_teacher_agreement_versions (version_id, body, text_hash, web_reading_clause) values ('teacher-media-0.2', $agreement$Cho phép Một chút yoga dùng hình ảnh của bạn
Trước khi bắt đầu, xin bạn đọc và chọn. Bạn có thể đổi ý bất cứ lúc nào trong phần "Cá nhân".
Phần A. Cần để bài học của bạn hiện trong ứng dụng
Tôi đồng ý để Một chút yoga (do Magicpen Digital vận hành) hiển thị trong ứng dụng Một chút yoga, cho học viên (kể cả khách chưa đăng nhập), những nội dung tôi tạo ra và được Owner duyệt: tên hiển thị, lời giới thiệu, ảnh chân dung (nếu tôi đã tải lên và được duyệt), hình ảnh và giọng nói của tôi trong video và ảnh bài học, và tên tôi ghi là người dạy.
Việc hiển thị này chỉ trong ứng dụng và trang giảng viên của Một chút yoga, và chỉ với nội dung đã được duyệt và xuất bản.
Phần B. Không bắt buộc: giới thiệu và truyền thông
Tôi đồng ý để Một chút yoga dùng tên, ảnh chân dung và hình ảnh trích từ video bài học của tôi (không dùng giọng nói riêng ngoài video đã xuất bản) để giới thiệu ứng dụng và khoá học: trên trang cửa hàng ứng dụng (như Google Play), trang web và kênh mạng xã hội của Một chút yoga.
Tôi cũng đồng ý để bài đọc tôi soạn, sau khi Owner duyệt và bật, được đăng trên trang web công khai của Một chút yoga, có ghi tên tôi. Máy tìm kiếm và trợ lý AI có thể đọc và trích lại. Khi tôi rút phần B, trang được gỡ; bản đã bị sao chép ở nơi khác có thể không gỡ hết.
Tôi hiểu: nếu không chọn mục này, bài học của tôi vẫn hiện trong ứng dụng như phần A.
- Thời hạn: đến khi tôi rút lại.
- Rút lại: bạn rút phần B (hoặc cả A) trong "Cá nhân", hoặc gửi email cho đầu mối hỗ trợ. Sau khi rút: chúng tôi ngừng dùng cho nội dung mới và gỡ khỏi trang web, ứng dụng, cửa hàng trong thời gian hợp lý. Bản đã đăng/tải/chụp màn hình trước đó bởi người khác, hoặc đã nằm trong bài đăng cũ trên mạng xã hội, có thể không gỡ hết được.
- Không trả phí cho việc dùng này, trừ khi hai bên có thỏa thuận riêng bằng văn bản.
- Quyền tác giả nội dung bài học: theo quy định về quyền nội dung hiện có khi Owner duyệt phiên bản; thỏa thuận này không chuyển quyền tác giả.
- Không dùng hình ảnh, giọng nói của bạn để huấn luyện hay tạo nội dung bằng AI, và không tạo hình giả giống bạn.
- Liên kết: Chính sách quyền riêng tư (mục giảng viên) và Điều khoản.$agreement$, pg_catalog.repeat('0', 64), true);
do $hash$
begin
  if (select v.text_hash from private.mcy_teacher_agreement_versions v where v.version_id = 'teacher-media-0.2')
       <> '61d6967e522589ba35cd436ce48fe980d079deba904b59e8350018270153f2c2' then
    raise exception 'reading_web_drift: the stored text is not the approved teacher-media-0.2 text' using errcode = '55000';
  end if;
end
$hash$;
update private.mcy_teacher_agreement_current set version_id = 'teacher-media-0.2', updated_at = pg_catalog.clock_timestamp() where singleton;

-- 3. Private helpers (no role may execute them directly).
-- Part B in force and last agreed on a text that has the web reading clause. A later text version does not remove it by itself;
-- any withdrawal (of B, or of A which takes B) does, at once.
create function private.mcy_reading_web_consent(p_user uuid) returns boolean language plpgsql stable set search_path = '' as $$
declare r record; v_b boolean := false; v_version text;
begin
  for r in select a.event_kind, a.part_b, a.version_id from private.mcy_teacher_agreements a where a.user_id = p_user order by a.seq loop
    if r.event_kind = 'agree' then
      v_b := r.part_b; v_version := r.version_id;
    else
      v_b := false;
    end if;
  end loop;
  return v_b and coalesce((select v.web_reading_clause from private.mcy_teacher_agreement_versions v where v.version_id = v_version), false);
end $$;

-- One row per approved reading-unit version in the database (registry-only units have no author and never reach the web).
create function private.mcy_reading_web_rows()
returns table (candidate_id text, content_version text, app_on boolean, web_on boolean, author_name text, consent boolean,
  withdrawn boolean, changed_at timestamptz)
language sql stable set search_path = '' as $$
  select s.candidate_id, s.content_version,
    coalesce(p.visible and p.updated_at >= s.updated_at, false),
    coalesce(p.web_visible and p.web_updated_at >= s.updated_at, false),
    case when i.author_kind = 'teacher' and i.author_id is not null and private.mcy_teacher_agreement_is_teacher(i.author_id)
      then (select nullif(pg_catalog.btrim(t.public_name), '') from public.teachers t where t.user_id = i.author_id and t.active) end,
    case when i.author_kind = 'teacher' and i.author_id is not null then private.mcy_reading_web_consent(i.author_id) end, -- null: no teacher wrote it, so there is nobody to ask
    p.web_withdrawn_at is not null,
    s.updated_at
  from private.mcy_content_review_states s
  join private.mcy_content_items i on i.item_id = s.candidate_id and i.kind = 'reading_unit'
  left join private.mcy_reading_publication p on p.candidate_id = s.candidate_id and p.content_version = s.content_version
  where s.scope = 'learning_reading' and s.decision = 'approved'
    and exists (select 1 from private.mcy_content_versions v where v.item_id = s.candidate_id and v.content_hash = s.content_version)
$$;

-- 4. RPCs.
create function public.mcy_reading_web_allowed() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('candidate_id', w.candidate_id,
      'content_version', w.content_version, 'author_name', w.author_name, 'reviewed_at', w.changed_at) order by w.candidate_id, w.content_version)
    from private.mcy_reading_web_rows() w where w.web_on and w.app_on and w.author_name is not null and w.consent), '[]'::jsonb);
end $$;

create function public.mcy_reading_web_state(p_actor_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  return coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('candidate_id', w.candidate_id,
      'content_version', w.content_version, 'web_on', w.web_on, 'author_name', w.author_name, 'consent', w.consent,
      'withdrawn', w.withdrawn)
      order by w.candidate_id, w.content_version)
    from private.mcy_reading_web_rows() w), '[]'::jsonb);
end $$;

-- Turning the web on needs the app switch, the author's consent and a named author, reported in that order (board BD-3); turning it off is always allowed (the daily
-- change limit applies to turning on only).
create function public.mcy_reading_publication_set_web(p_actor_id uuid, p_candidate jsonb, p_web boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v private.mcy_content_review_states%rowtype; cur private.mcy_reading_publication%rowtype; w record; receipt jsonb; had boolean;
begin
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  perform private.mcy_content_review_validate(p_candidate);
  if p_candidate->>'scope' <> 'learning_reading' or p_web is null then raise exception using errcode = '22023', message = 'invalid_publication'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mcy-reading-publication', 0));
  if private.mcy_content_review_actor(p_actor_id) <> 'owner' then raise exception using errcode = '42501', message = 'owner_access_required'; end if;
  if p_web and (select pg_catalog.count(*) from private.mcy_reading_publication_events e
      where e.actor_id = p_actor_id and e.occurred_at > pg_catalog.clock_timestamp() - interval '24 hours') >= 200 then
    raise exception using errcode = 'PT429', message = 'reading_publication_limit_reached';
  end if;
  select * into v from private.mcy_content_review_states s
    where s.candidate_id = p_candidate->>'id' and s.content_version = p_candidate->>'version' for share;
  if not found then raise exception using errcode = '22023', message = 'no_existing_review'; end if;
  if v.title <> p_candidate->>'title' or v.scope <> p_candidate->>'scope' then raise exception using errcode = '22023', message = 'candidate_metadata_mismatch'; end if;
  select * into cur from private.mcy_reading_publication p
    where p.candidate_id = v.candidate_id and p.content_version = v.content_version for update;
  had := found;
  if p_web then
    if v.decision <> 'approved' then raise exception using errcode = '22023', message = 'unit_not_approved'; end if;
    if not had or not cur.visible or cur.updated_at < v.updated_at then raise exception using errcode = 'PT409', message = 'reading_web_app_off'; end if;
    select r.author_name, r.consent into w from private.mcy_reading_web_rows() r
      where r.candidate_id = v.candidate_id and r.content_version = v.content_version;
    if not found then raise exception using errcode = 'PT409', message = 'reading_web_author_missing'; end if;
    if w.consent is false then raise exception using errcode = 'PT409', message = 'reading_web_consent_missing'; end if;
    if w.author_name is null then raise exception using errcode = 'PT409', message = 'reading_web_author_missing'; end if;
  end if;
  update private.mcy_reading_publication p set web_visible = false
    where p.candidate_id = v.candidate_id and p.content_version <> v.content_version and p.web_visible;
  if not had or (cur.web_visible = p_web and (not p_web or cur.web_updated_at >= v.updated_at)) then
    return pg_catalog.jsonb_build_object('candidate_id', v.candidate_id, 'content_version', v.content_version, 'web_visible', p_web, 'unchanged', true);
  end if;
  update private.mcy_reading_publication p set web_visible = p_web, web_updated_at = pg_catalog.clock_timestamp()
    where p.candidate_id = v.candidate_id and p.content_version = v.content_version;
  receipt := pg_catalog.jsonb_build_object('candidate_id', v.candidate_id, 'content_version', v.content_version, 'web_visible', p_web, 'unchanged', false);
  insert into private.mcy_reading_publication_events (actor_id, kind, candidate_id, content_version, payload, occurred_at)
    values (p_actor_id, 'web', v.candidate_id, v.content_version, receipt, pg_catalog.clock_timestamp());
  return receipt;
end $$;

revoke all on function private.mcy_reading_publication_web_guard(), private.mcy_reading_publication_web_one_version(),
  private.mcy_reading_web_after_withdraw(), private.mcy_reading_web_consent(uuid), private.mcy_reading_web_rows()
  from public, anon, authenticated, service_role;
revoke all on function public.mcy_reading_web_allowed(), public.mcy_reading_web_state(uuid),
  public.mcy_reading_publication_set_web(uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.mcy_reading_web_allowed(), public.mcy_reading_web_state(uuid),
  public.mcy_reading_publication_set_web(uuid, jsonb, boolean) to service_role;
