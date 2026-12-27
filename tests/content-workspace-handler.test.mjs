import assert from 'node:assert/strict';
import test from 'node:test';
import {createOwnerControlPlaneHandler} from '../supabase/functions/_shared/ownerControlPlane.ts';
import {validPayload, validReadingUnit, readingEditProblem} from '../supabase/functions/_shared/contentWorkspaceContract.ts';
import {videoCatalogItems} from '../supabase/functions/_shared/videoCatalogCandidates.ts';
import {readingUnitCandidates} from '../supabase/functions/_shared/readingUnitCandidates.ts';
import {reviewChecks} from '../supabase/functions/_shared/contentReviewContract.ts';
const actor='55000000-0000-4000-8000-000000000001';
const lesson={youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait'};
function harness(options={}) {
  const calls=[];
  const handler=createOwnerControlPlaneHandler({
    env:key=>key==='SUPABASE_URL'?'https://mhumbczqrzutdnraafhs.supabase.co':options.env?.[key],
    clients:()=>({user:{auth:{getUser:async()=>({data:{user:options.identity===false?null:{id:actor,email_confirmed_at:'2026-10-01'}},error:null})}},server:{rpc:async(name,args)=>{calls.push({name,args});if(options.throwWrite)throw new Error('private failure must not leak');const out=typeof options.rpc==='function'?options.rpc(name,args,calls.length):options.rpc;return out??{data:{item_id:'video-0123456789abcdef',seq:1,content_hash:'a'.repeat(64),unchanged:false},error:null};}}}),
    readModels:async()=>{throw new Error('Content must not call provider');},readJson:(r)=>r.json(),isBodyTooLarge:()=>false,isBodyTimeout:()=>false
  });
  return {calls,run:async(body,token=true)=>{const r=await handler(new Request('https://edge.invalid',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer fictional-only'}:{})},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};}};
}
const save=(patch={})=>({action:'save_content',kind:'video_lesson',title:'Fictional lesson',payload:lesson,expectedSeq:0,...patch});
const review=(patch={})=>({action:'review_content',itemId:'video-0123456789abcdef',seq:1,expectedRevision:0,decision:'changes_requested',qualification:'Fictional test qualification only',reviewBasis:'Fictional test basis only',rightsBasis:'Fictional rights test only',checklist:Object.fromEntries(reviewChecks.map(k=>[k,false])),...patch});

test('verified identity precedes any content data, and the actor always comes from the token',async()=>{
  const h=harness({identity:false});assert.equal((await h.run({action:'list_content'},false)).status,401);assert.equal(h.calls.length,0);
  const none=harness({identity:false});assert.equal((await none.run({action:'list_content'})).status,401);assert.equal(none.calls.length,0);
  const ok=harness({rpc:{data:{role:'teacher',items:[]},error:null}});
  const r=await ok.run({action:'list_content'});assert.deepEqual([r.status,r.body.published,ok.calls[0].name,ok.calls[0].args.p_actor_id],[200,false,'mcy_content_list',actor]);
  const forged=await harness().run({action:'list_content',actorId:'someone-else'});assert.equal(forged.status,400);
});
test('read validates the item id and version before calling the database',async()=>{
  for(const body of [{action:'read_content'},{action:'read_content',itemId:'Bad Id'},{action:'read_content',itemId:'video-x',seq:0},{action:'read_content',itemId:'video-x',seq:1.5},{action:'read_content',itemId:'video-x',extra:1}]){const h=harness();assert.equal((await h.run(body)).status,400,JSON.stringify(body));assert.equal(h.calls.length,0);}
  const h=harness({rpc:{data:{item_id:'video-x',seq:2,payload:lesson},error:null}});const r=await h.run({action:'read_content',itemId:'video-x',seq:2});assert.deepEqual([r.status,h.calls[0].args.p_seq,h.calls[0].args.p_item_id,r.body.version.seq],[200,2,'video-x',2]);
  const latest=harness();await latest.run({action:'read_content',itemId:'video-x'});assert.equal(latest.calls[0].args.p_seq,null);
});
test('save accepts only strict payloads of authorable kinds, and sends the verified actor',async()=>{
  const bad=[save({payload:{...lesson,youtubeId:'short'}}),save({payload:{...lesson,extra:true}}),save({payload:{...lesson,summary:''}}),save({payload:{...lesson,orientation:'square'}}),save({payload:{...lesson,durationLabel:'43s'}}),save({payload:[]}),save({payload:null}),
    save({kind:'reading_unit',payload:{steps:[]}}),save({kind:'bogus'}),save({title:' '}),save({title:'x'.repeat(201)}),save({expectedSeq:-1}),save({expectedSeq:'0'}),save({expectedSeq:undefined}),save({itemId:'Bad Id'}),save({actorId:actor}),
    save({kind:'course_group',payload:{summary:'s',lessonIds:['not-a-video']}}),save({kind:'course_group',payload:{summary:'s',lessonIds:['video-a','video-a']}}),
    save({kind:'screen_text',payload:{locale:'fr-FR',entries:{a:'b'}}}),save({kind:'screen_text',payload:{locale:'vi-VN',entries:{}}}),save({kind:'screen_text',payload:{locale:'vi-VN',entries:{'Bad Key':'b'}}}),
    // Locked ("đã chốt") and unknown keys are refused, not ignored; replacement text is plain (no placeholders or markup).
    save({kind:'screen_text',payload:{locale:'vi-VN',entries:{'welcome.quote':'x'}}}),save({kind:'screen_text',payload:{locale:'vi-VN',entries:{greeting:'Xin chào'}}}),
    save({kind:'screen_text',payload:{locale:'vi-VN',entries:{'discover.freeCourses':'{count} bài'}}}),save({kind:'screen_text',payload:{locale:'vi-VN',entries:{'discover.freeCourses':'<b>x</b>'}}}),
    save({kind:'screen_text',payload:{locale:'vi-VN',entries:{'discover.freeCourses':'  '}}}),
    save({payload:{...lesson,summary:'x'.repeat(21000)}})];
  for(const body of bad){const h=harness();const r=await h.run(body);assert.equal(r.status,400,JSON.stringify(body).slice(0,80));assert.equal(h.calls.length,0);}
  const good=harness();const r=await good.run(save({itemId:'video-0123456789abcdef',expectedSeq:2,title:'  Fictional lesson  '}));
  assert.deepEqual([r.status,r.body.published,good.calls[0].name,good.calls[0].args.p_actor_id,good.calls[0].args.p_title,good.calls[0].args.p_expected_seq],[200,false,'mcy_content_save_version',actor,'Fictional lesson',2]);
  const fresh=harness();await fresh.run(save());assert.equal(fresh.calls[0].args.p_item_id,null);
  for(const kind of ['course_group','screen_text']){const payload=kind==='course_group'?{summary:'Fictional group',lessonIds:['video-a-01'],guidance:{reviewed:false,benefits:['b'],cautions:['c']}}:{locale:'vi-VN',entries:{'discover.freeCourses':'Từ kênh Một chút yoga'}};const h=harness();assert.equal((await h.run(save({kind,payload}))).status,200,kind);}
});
test('database refusals map to stable codes and never leak details',async()=>{
  const cases=[[{code:'PT409',message:'content_conflict'},409,'content_conflict'],[{code:'PT429',message:'content_limit_reached'},429,'content_limit_reached'],
    [{code:'42501',message:'content_kind_not_allowed'},403,'content_kind_not_allowed'],[{code:'42501',message:'teacher_content_is_reviewed_not_edited'},403,'teacher_content_is_reviewed_not_edited'],
    [{code:'42501',message:'owner_access_required'},403,'owner_access_required'],[{code:'42501',message:'Private detail'},403,'content_access_required'],
    [{code:'22023',message:'content_item_not_found'},404,'content_item_not_found'],[{code:'22023',message:'content_not_submitted'},409,'content_not_submitted'],[{code:'22023',message:'Private detail'},400,'invalid_content'],
    [{code:'XX000',message:'Private detail'},503,'content_result_uncertain'],[undefined,503,'content_result_uncertain']];
  for(const [error,status,code] of cases){const h=harness({rpc:{data:error?null:'not an object',error:error??null}});const r=await h.run(save());assert.deepEqual([r.status,r.body.error],[status,code]);assert.ok(!JSON.stringify(r.body).includes('Private'));}
  const thrown=await harness({throwWrite:true}).run(save()).catch(e=>e);assert.ok(thrown instanceof Error||thrown.status>=500);
});
test('submit and review validate first; a decision never publishes or enables AI',async()=>{
  for(const body of [{action:'submit_content',itemId:'video-x'},{action:'submit_content',itemId:'video-x',expectedSeq:0},{action:'submit_content',itemId:'Bad',expectedSeq:1}]){const h=harness();assert.equal((await h.run(body)).status,400);assert.equal(h.calls.length,0);}
  const sub=harness();const s=await sub.run({action:'submit_content',itemId:'video-x',expectedSeq:3});assert.deepEqual([s.status,sub.calls[0].name,sub.calls[0].args.p_expected_seq,s.body.published],[200,'mcy_content_submit',3,false]);
  const cases=[review({actorId:actor}),review({seq:0}),review({expectedRevision:-1}),review({decision:'published'}),review({qualification:' '}),review({rightsBasis:'short'}),review({checklist:{...review().checklist,extra:true}}),review({checklist:{...review().checklist,rightsConfirmed:'true'}}),review({itemId:'Bad Id'})];
  for(const body of cases){const h=harness();assert.equal((await h.run(body)).status,400,JSON.stringify(body).slice(0,60));assert.equal(h.calls.length,0);}
  const ok=harness({rpc:{data:{decision:'changes_requested',revision:1,published:false},error:null}});const r=await ok.run(review());
  assert.deepEqual([r.status,r.body.published,r.body.aiEnabled,ok.calls[0].name,ok.calls[0].args.p_actor_id,ok.calls[0].args.p_seq],[200,false,false,'mcy_content_review_item',actor,1]);
  const teacher=harness({rpc:{data:null,error:{code:'42501',message:'owner_access_required'}}});assert.deepEqual((await teacher.run(review())).body,{error:'owner_access_required'});
});
test('import_catalog records readings with their registry hashes and videos without one, counts results, and stops on the first refusal',async()=>{
  const h=harness({rpc:(name,args,n)=>({data:{item_id:args.p_item_id,unchanged:n%5===0},error:null})});
  const r=await h.run({action:'import_catalog'});
  const total=readingUnitCandidates.length+videoCatalogItems.length;
  assert.deepEqual([r.status,r.body.total,r.body.created+r.body.unchanged,r.body.published],[200,total,total,false]);
  assert.equal(h.calls.length,total);assert.ok(h.calls.every(c=>c.name==='mcy_content_import'&&c.args.p_actor_id===actor));
  for(const c of readingUnitCandidates){const call=h.calls.find(x=>x.args.p_item_id===c.id);assert.deepEqual([call.args.p_kind,call.args.p_trusted_hash],['reading_unit',c.version]);}
  assert.ok(h.calls.filter(x=>x.args.p_kind!=='reading_unit').every(x=>x.args.p_trusted_hash===null));
  assert.deepEqual(new Set(h.calls.map(c=>c.args.p_kind)),new Set(['reading_unit','video_lesson','course_group']));
  const stop=harness({rpc:(name,args,n)=>n===1?{data:null,error:{code:'42501',message:'owner_access_required'}}:{data:{unchanged:false},error:null}});
  const denied=await stop.run({action:'import_catalog'});assert.deepEqual([denied.status,denied.body.error,denied.body.created,stop.calls.length],[403,'owner_access_required',0,1]);
  assert.equal((await harness().run({action:'import_catalog',extra:1})).status,400);
});
test('the prepared video catalogue is itself valid and internally consistent',()=>{
  const ids=new Set(videoCatalogItems.map(i=>i.id));assert.equal(ids.size,videoCatalogItems.length);
  const lessons=videoCatalogItems.filter(i=>i.kind==='video_lesson'),groups=videoCatalogItems.filter(i=>i.kind==='course_group');
  assert.deepEqual([lessons.length,groups.length],[38,3]);
  for(const item of videoCatalogItems){assert.ok(validPayload(item.kind,item.payload),item.id);assert.ok(item.id.startsWith(item.kind==='video_lesson'?'video-':'group-'));assert.ok(JSON.stringify(item.payload).length<24000);}
  for(const g of groups)for(const id of g.payload.lessonIds)assert.ok(ids.has(id),`${g.id} -> ${id}`);
  assert.equal(new Set(lessons.map(l=>l.payload.youtubeId)).size,38);
});

const config = () => ({ discover_order: ['editors_choice', 'video_groups', 'quick_find', 'reading'], policies: { show_teacher_names: true, ai_image_label: true }, editors_choice: [], review_rules: Object.fromEntries(['video_lesson', 'course_group', 'reading_unit', 'screen_text'].map(k => [k, { owner_self_review: true }])) });
test('read_display returns the configuration, log and the shown versions; only the verified actor reaches the database', async () => {
  const h = harness({ rpc: name => name === 'mcy_display_read' ? { data: { version_no: 3, config: config(), log: [] }, error: null } : { data: { rows: [{ item_id: 'video-x', seq: 1, visible: true, effective: true }] }, error: null } });
  const r = await h.run({ action: 'read_display' });
  assert.deepEqual([r.status, r.body.version_no, r.body.visibility.length, r.body.published, h.calls.map(c => c.name), h.calls.every(c => c.args.p_actor_id === actor)], [200, 3, 1, false, ['mcy_display_read', 'mcy_content_visibility_list'], true]);
  assert.equal((await harness().run({ action: 'read_display', actorId: 'x' })).status, 400);
});
test('save_display validates the whole configuration before any call, including the video-first rule', async () => {
  const bad = [{ ...config(), extra: 1 }, { ...config(), discover_order: ['reading', 'video_groups', 'quick_find', 'editors_choice'] }, { ...config(), discover_order: ['editors_choice', 'video_groups', 'reading'] },
    { ...config(), policies: { show_teacher_names: 'yes', ai_image_label: true } }, { ...config(), editors_choice: ['a', 'b', 'c', 'd'] }, { ...config(), editors_choice: ['x', 'x'] }, { ...config(), editors_choice: ['Bad Id'] },
    { ...config(), review_rules: { video_lesson: { owner_self_review: true } } }, { ...config(), review_rules: { ...config().review_rules, screen_text: { owner_self_review: 1 } } }];
  for (const c of bad) { const h = harness(); const r = await h.run({ action: 'save_display', expectedVersion: 1, config: c }); assert.deepEqual([r.status, r.body.error, h.calls.length], [400, 'invalid_display_config', 0]); }
  for (const body of [{ action: 'save_display', config: config() }, { action: 'save_display', expectedVersion: 0, config: config() }, { action: 'save_display', expectedVersion: 1, config: config(), actorId: actor }]) { const h = harness(); assert.equal((await h.run(body)).status, 400); assert.equal(h.calls.length, 0); }
  const moved = { ...config(), discover_order: ['video_groups', 'editors_choice', 'quick_find', 'reading'] };
  const ok = harness(); const r = await ok.run({ action: 'save_display', expectedVersion: 2, config: moved });
  assert.deepEqual([r.status, r.body.snapshotSynced, ok.calls[0].name, ok.calls[0].args.p_actor_id, ok.calls[0].args.p_expected_version], [200, undefined, 'mcy_display_save', actor, 2]);
});
test('set_visibility validates, sends the exact version and maps refusals to stable codes', async () => {
  for (const body of [{ action: 'set_visibility', itemId: 'Bad Id', seq: 1, visible: true }, { action: 'set_visibility', itemId: 'video-x', seq: 0, visible: true }, { action: 'set_visibility', itemId: 'video-x', seq: 1, visible: 'true' }, { action: 'set_visibility', itemId: 'video-x', seq: 1 }]) {
    const h = harness(); assert.deepEqual([(await h.run(body)).status, h.calls.length], [400, 0]);
  }
  const ok = harness(); const r = await ok.run({ action: 'set_visibility', itemId: 'video-x', seq: 2, visible: true });
  assert.deepEqual([r.status, ok.calls[0].name, ok.calls[0].args.p_seq, ok.calls[0].args.p_visible, r.body.snapshotSynced], [200, 'mcy_content_set_visibility', 2, true, undefined]);
  const cases = [[{ code: '22023', message: 'content_not_approved' }, 409, 'content_not_approved'], [{ code: '22023', message: 'editors_choice_not_shown' }, 409, 'editors_choice_not_shown'], [{ code: '22023', message: 'invalid_display_config' }, 400, 'invalid_display_config'],
    [{ code: 'PT409', message: 'display_conflict' }, 409, 'display_conflict'], [{ code: 'PT409', message: 'content_conflict' }, 409, 'content_conflict'], [{ code: '42501', message: 'self_review_not_allowed' }, 403, 'self_review_not_allowed'],
    [{ code: '42501', message: 'owner_access_required' }, 403, 'owner_access_required'], [{ code: 'XX000', message: 'Private detail' }, 503, 'content_result_uncertain']];
  for (const [error, status, code] of cases) { const h = harness({ rpc: { data: null, error } }); const x = await h.run({ action: 'set_visibility', itemId: 'video-x', seq: 1, visible: false }); assert.deepEqual([x.status, x.body.error], [status, code]); assert.ok(!JSON.stringify(x.body).includes('Private')); }
});
test('set_visibility deferSnapshot (bulk visibility 2/12): boolean only, same receipt, no snapshot rebuild in that call, other keys still refused', async () => {
  for (const extra of [{ deferSnapshot: 'true' }, { deferSnapshot: 1 }, { deferSnapshot: null }, { deferSnapshots: true }, { snapshot: true }]) {
    const h = harness(); assert.deepEqual([(await h.run({ action: 'set_visibility', itemId: 'video-x', seq: 1, visible: true, ...extra })).status, h.calls.length], [400, 0], JSON.stringify(extra));
  }
  const deferred = harness();
  const r = await deferred.run({ action: 'set_visibility', itemId: 'video-x', seq: 3, visible: false, deferSnapshot: true });
  assert.deepEqual([r.status, deferred.calls.map(c => c.name), deferred.calls[0].args.p_seq, deferred.calls[0].args.p_visible, r.body.snapshotDeferred, 'snapshotSynced' in r.body, r.body.receipt.item_id], [200, ['mcy_content_set_visibility'], 3, false, true, false, 'video-0123456789abcdef']);
  // Without the key the behaviour is unchanged: the rebuild is still attempted by this call.
  const plain = harness(); const p = await plain.run({ action: 'set_visibility', itemId: 'video-x', seq: 3, visible: true, deferSnapshot: false });
  // (no storage on this harness, so the rebuild reports undefined, exactly as the existing single-item test expects)
  assert.deepEqual([p.status, p.body.snapshotDeferred, p.body.snapshotSynced], [200, undefined, undefined]);
  // A refusal still maps to the same stable code even when the rebuild is deferred.
  const refused = harness({ rpc: { data: null, error: { code: 'PT429', message: 'content_limit_reached' } } });
  const x = await refused.run({ action: 'set_visibility', itemId: 'video-x', seq: 1, visible: true, deferSnapshot: true });
  assert.deepEqual([x.status, x.body.error], [429, 'content_limit_reached']);
  // The single rebuild at the end of a batch: no storage on this harness, so the action reports not ready instead of claiming success.
  const sync = harness(); const s = await sync.run({ action: 'sync_content_snapshot' });
  assert.deepEqual([s.status, s.body.error], [503, 'content_publication_not_ready']);
});
test('video lesson payloads accept only known, unique browse areas',()=>{
  const base={youtubeId:'AAAAAAAAAAA',summary:'Fictional',durationLabel:'0:43',orientation:'portrait'};
  assert.equal(validPayload('video_lesson',{...base,areas:['back','poses']}),true);
  assert.equal(validPayload('video_lesson',{...base,areas:[]}),true);
  assert.equal(validPayload('video_lesson',base),true);
  for(const bad of [['nope'],['back','back'],'back',[1],['back','neck-shoulders','hips-legs','whole-body','poses','back']])assert.equal(validPayload('video_lesson',{...base,areas:bad}),false,JSON.stringify(bad));
});
test('read_tracking (W1/T1) takes only the action, sends the verified actor and returns only the items list', async () => {
  const ok = harness({ rpc: { data: { role: 'teacher', items: [{ item_id: 'video-0123456789abcdef', kind: 'video_lesson', shown_seq: null, on_app: false, history: [], courses: [] }] }, error: null } });
  const r = await ok.run({ action: 'read_tracking' });
  assert.deepEqual([r.status, ok.calls[0].name, ok.calls[0].args.p_actor_id, Object.keys(r.body)], [200, 'mcy_content_tracking', actor, ['items']]);
  for (const body of [{ action: 'read_tracking', itemId: 'video-0123456789abcdef' }, { action: 'read_tracking', actorId: 'someone-else' }]) {
    const h = harness(); assert.equal((await h.run(body)).status, 400); assert.equal(h.calls.length, 0);
  }
  const refused = harness({ rpc: { data: null, error: { code: '42501', message: 'content_review_access_required' } } });
  assert.deepEqual(await refused.run({ action: 'read_tracking' }), { status: 403, body: { error: 'content_access_required' } });
  const odd = harness({ rpc: { data: { items: 'x' }, error: null } });
  assert.equal((await odd.run({ action: 'read_tracking' })).status, 503);
});
test('sharing (Owner 28/11, option A) validates strictly, sends the verified actor and maps refusals', async () => {
  const reviewer = '22222222-2222-4222-8222-222222222222';
  const ok = harness({ rpc: { data: { item_id: 'video-x', reviewer_id: reviewer, active: true, expires_at: 'x', unchanged: false }, error: null } });
  const r = await ok.run({ action: 'share_set', itemId: 'video-x', reviewerId: reviewer, active: true, expiresInDays: 7 });
  assert.deepEqual([r.status, ok.calls[0].name, ok.calls[0].args], [200, 'mcy_content_share_set', { p_actor_id: actor, p_item_id: 'video-x', p_reviewer_id: reviewer, p_active: true, p_expires_in_days: 7 }]);
  for (const body of [{ action: 'share_set', itemId: 'video-x', reviewerId: 'not-a-uuid', active: true, expiresInDays: 7 }, { action: 'share_set', itemId: 'video-x', reviewerId: reviewer, active: 'yes', expiresInDays: 7 },
    { action: 'share_set', itemId: 'video-x', reviewerId: reviewer, active: true, expiresInDays: 31 }, { action: 'share_set', itemId: 'video-x', reviewerId: reviewer, active: true }, { action: 'share_set', itemId: 'Bad Id', reviewerId: reviewer, active: true, expiresInDays: 7 },
    { action: 'share_set', itemId: 'video-x', reviewerId: reviewer, active: true, expiresInDays: 7, decision: 'approved' }]) {
    const h = harness(); const x = await h.run(body); assert.equal(x.status, 400); assert.equal(h.calls.length, 0);
  }
  for (const [error, status, code] of [[{ code: '42501', message: 'active_teacher_required' }, 403, 'active_teacher_required'], [{ code: '42501', message: 'owner_access_required' }, 403, 'owner_access_required'],
    [{ code: '22023', message: 'invalid_share' }, 400, 'invalid_share'], [{ code: '22023', message: 'content_item_not_found' }, 404, 'content_item_not_found'], [{ code: 'PT429', message: 'content_limit_reached' }, 429, 'content_limit_reached']]) {
    const h = harness({ rpc: { data: null, error } }); const x = await h.run({ action: 'share_set', itemId: 'video-x', reviewerId: reviewer, active: false, expiresInDays: 1 }); assert.deepEqual([x.status, x.body.error], [status, code]);
  }
  const read = harness({ rpc: { data: { shareable: true, shares: [], eligible: [], notes: [] }, error: null } });
  assert.deepEqual([(await read.run({ action: 'share_read', itemId: 'video-x' })).status, read.calls[0].name], [200, 'mcy_content_share_read']);
  const list = harness({ rpc: { data: { items: [] }, error: null } });
  assert.deepEqual(await list.run({ action: 'shared_list' }), { status: 200, body: { items: [] } });
  assert.equal((await harness().run({ action: 'shared_list', itemId: 'video-x' })).status, 400);
  const note = harness({ rpc: { data: { item_id: 'video-x', seq: 2 }, error: null } });
  const n = await note.run({ action: 'share_note', itemId: 'video-x', seq: 2, note: '  Góp ý hư cấu  ' });
  assert.deepEqual([n.status, note.calls[0].name, note.calls[0].args.p_note, note.calls[0].args.p_actor_id], [200, 'mcy_content_share_note', 'Góp ý hư cấu', actor]);
  for (const body of [{ action: 'share_note', itemId: 'video-x', seq: 0, note: 'x' }, { action: 'share_note', itemId: 'video-x', seq: 1, note: ' ' }, { action: 'share_note', itemId: 'video-x', seq: 1, note: 'x'.repeat(1001) }]) {
    const h = harness(); assert.deepEqual([(await h.run(body)).status, h.calls.length], [400, 0]);
  }
  const stale = harness({ rpc: { data: null, error: { code: 'PT409', message: 'content_conflict' } } });
  assert.deepEqual((await stale.run({ action: 'share_note', itemId: 'video-x', seq: 1, note: 'x' })).body, { error: 'content_conflict' });
  const legacy = harness({ rpc: { data: { items: [{ item_id: 'video-x', seq: 1 }] }, error: null } });
  const l = await legacy.run({ action: 'legacy_lessons' });
  assert.deepEqual([l.status, legacy.calls[0].name, l.body.items.length], [200, 'mcy_content_legacy_lessons', 1]);
});

test('teacher_roster (W2) reads the Owner roster with the actor from the token, rejects extra keys and maps a refusal to 403', async () => {
  const ok = harness({ rpc: { data: { teachers: [{ label: 'Giảng viên hư cấu', email_masked: 't***@example.test' }], invites: [] }, error: null } });
  const r = await ok.run({ action: 'teacher_roster' });
  assert.deepEqual([r.status, ok.calls[0].name, ok.calls[0].args, r.body.teachers.length, r.body.invites.length], [200, 'mcy_owner_teacher_roster', { p_actor_id: actor }, 1, 0]);
  const extra = harness();
  assert.deepEqual([(await extra.run({ action: 'teacher_roster', actorId: actor })).status, extra.calls.length], [400, 0]);
  const refused = harness({ rpc: { data: null, error: { code: '42501', message: 'owner_access_required' } } });
  assert.deepEqual(await refused.run({ action: 'teacher_roster' }), { status: 403, body: { error: 'owner_access_required' } });
  const odd = harness({ rpc: { data: { teachers: null }, error: null } });
  assert.equal((await odd.run({ action: 'teacher_roster' })).status, 503);
});

// E2 (Owner 30/11): a teacher edits the text and the order or blocks of a reading unit; images, identity and language stay.
const baseUnit=()=>JSON.parse(JSON.stringify(readingUnitCandidates.find(c=>c.id==='reading-cobra').unit));
const readingSave=(unit,patch={})=>({action:'save_content',kind:'reading_unit',itemId:'reading-cobra',title:unit.title,payload:unit,expectedSeq:1,...patch});
test('every prepared reading unit is a valid reading_unit payload and an unchanged save is an allowed edit',()=>{
  for(const c of readingUnitCandidates){const u=JSON.parse(JSON.stringify(c.unit));assert.equal(validReadingUnit(u),true,c.id);assert.equal(readingEditProblem(u,u),null,c.id);assert.ok(JSON.stringify(u).length<20000,c.id);}
});
test('a reading unit payload is strict: markup, links, unknown keys, duplicate or misnumbered steps and a missing stop guidance are refused',()=>{
  const bad=[u=>{u.extra=1},u=>{u.title='<b>x</b>'},u=>{u.intro='Xem https://example.com'},u=>{u.steps[0].body='www.example.com'},u=>{u.steps[0].extra=1},u=>{u.steps[1].id=u.steps[0].id},u=>{u.steps[1].order=5},u=>{u.steps=[]},
    u=>{u.steps[0].body=''},u=>{u.steps[0].body='x'.repeat(2001)},u=>{delete u.stopGuidance},u=>{u.stopGuidance=''},u=>{u.locale='fr FR'},u=>{u.steps[0].id='Bad Id'},u=>{u.steps=Array.from({length:41},(_,i)=>({id:'s'+i,order:i+1,title:'t',body:'b'}))}];
  for(const mutate of bad){const u=baseUnit();mutate(u);assert.equal(validReadingUnit(u),false,String(mutate));}
});
test('the edit rule lets the text and the steps change but locks identity, language, media and the media of existing steps',()=>{
  const before=baseUnit();
  const edited=baseUnit();edited.title='Tên mới';edited.steps[0].body='Nội dung mới';edited.steps.reverse().forEach((s,i)=>{s.order=i+1});
  assert.equal(readingEditProblem(before,edited),null,'text and order are editable');
  const added=baseUnit();added.steps.push({id:'step-9',order:6,title:'Bước thêm',body:'Nội dung thêm'});assert.equal(readingEditProblem(before,added),null,'a new text-only step is allowed');
  const removed=baseUnit();removed.steps.pop();assert.equal(readingEditProblem(before,removed),null,'removing a step is allowed');
  const locked=[[u=>{u.unitId='other'},'unitId_locked'],[u=>{u.locale='en-US'},'locale_locked'],[u=>{u.revision='r99'},'revision_locked'],[u=>{u.media=[]},'media_locked'],[u=>{u.productionStatus='approved'},'productionStatus_locked'],[u=>{u.steps[0].mediaIds=[]},'step_mediaIds_locked'],
    [u=>{u.steps[0].entry='tư thế khác'},'step_entry_locked'],[u=>{u.steps.push({id:'step-9',order:6,title:'t',body:'b',mediaIds:[u.media[0].id]})},'new_step_has_media'],[u=>{u.steps.push({id:'step-9',order:6,title:'t',body:'b',exit:'x'})},'new_step_has_media']];
  for(const [mutate,reason] of locked){const u=baseUnit();mutate(u);assert.equal(readingEditProblem(before,u),reason,reason);}
});
test('save_content for a reading unit needs an existing item, reads the previous version and refuses a locked change before any write',async()=>{
  const previous=baseUnit();
  const rpc=(name)=>name==='mcy_content_read_version'?{data:{item_id:'reading-cobra',seq:1,payload:previous},error:null}:undefined;
  const ok=baseUnit();ok.steps[0].body='Nội dung mới do giảng viên viết';
  const h=harness({rpc});const r=await h.run(readingSave(ok));
  assert.deepEqual([r.status,h.calls.map(c=>c.name),h.calls[0].args.p_seq,h.calls[1].args.p_kind],[200,['mcy_content_read_version','mcy_content_save_version'],null,'reading_unit']);
  const create=harness({rpc});assert.equal((await create.run(createBody())).status,403,'the switch is off by default');assert.equal(create.calls.length,0);
  const lockedUnit=baseUnit();lockedUnit.media=[];const l=harness({rpc});const lr=await l.run(readingSave(lockedUnit));assert.deepEqual([lr.status,lr.body.error,l.calls.map(c=>c.name)],[400,'invalid_content',['mcy_content_read_version']]);
  const invalid=baseUnit();invalid.steps[0].body='<script>';const iv=harness({rpc});assert.equal((await iv.run(readingSave(invalid))).status,400);assert.equal(iv.calls.length,0);
  const denied=harness({rpc:name=>name==='mcy_content_read_version'?{data:null,error:{code:'42501',message:'Private detail'}}:undefined});const d=await denied.run(readingSave(ok));assert.deepEqual([d.status,d.body.error],[403,'content_access_required']);assert.deepEqual(denied.calls.map(c=>c.name),['mcy_content_read_version']);
});
test('set_expert_review validates, sends the verified actor and the exact version, and never takes an actor from the body', async () => {
  const good = { action: 'set_expert_review', itemId: 'course-neck', seq: 2, reviewed: true, expertName: '  Chuyên gia thử nghiệm  ' };
  const bad = [{ ...good, itemId: 'Bad Id' }, { ...good, seq: 0 }, { ...good, seq: 1.5 }, { ...good, reviewed: 'true' }, { ...good, reviewed: undefined }, { ...good, expertName: undefined }, { ...good, expertName: 'x' },
    { ...good, expertName: 7 }, { ...good, expertName: 'x'.repeat(81) }, { ...good, expertName: '<b>Tên</b>' }, { ...good, expertName: 'Xem https://example.invalid' }, { ...good, expertName: 'www.example.invalid' },
    { ...good, actorId: actor }, { ...good, extra: 1 }];
  for (const body of bad) { const h = harness(); const r = await h.run(body); assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(h.calls.length, 0, JSON.stringify(body)); }
  const ok = harness({ rpc: name => name === 'mcy_content_expert_set' ? { data: { item_id: 'course-neck', seq: 2, reviewed: true, unchanged: false }, error: null } : undefined });
  const r = await ok.run(good);
  assert.equal(r.status, 200);
  assert.deepEqual([ok.calls[0].name, ok.calls[0].args.p_actor_id, ok.calls[0].args.p_item_id, ok.calls[0].args.p_seq, ok.calls[0].args.p_reviewed, ok.calls[0].args.p_expert_name], ['mcy_content_expert_set', actor, 'course-neck', 2, true, 'Chuyên gia thử nghiệm']);
  assert.equal(r.body.receipt.reviewed, true);
  // Turning it off needs no name and sends none.
  const off = harness({ rpc: name => name === 'mcy_content_expert_set' ? { data: { item_id: 'course-neck', seq: 2, reviewed: false, unchanged: false }, error: null } : undefined });
  const o = await off.run({ action: 'set_expert_review', itemId: 'course-neck', seq: 2, reviewed: false });
  assert.deepEqual([o.status, off.calls[0].args.p_expert_name, off.calls[0].args.p_reviewed], [200, null, false]);
});
test('set_expert_review maps refusals to stable codes and never echoes database detail', async () => {
  const cases = [[{ code: '42501', message: 'owner_access_required' }, 403, 'owner_access_required'], [{ code: '42501', message: 'content_review_access_required' }, 403, 'content_access_required'],
    [{ code: '22023', message: 'invalid_expert_review' }, 400, 'invalid_expert_review'], [{ code: '22023', message: 'expert_review_not_applicable' }, 409, 'expert_review_not_applicable'],
    [{ code: '22023', message: 'content_item_not_found' }, 404, 'content_item_not_found'], [{ code: 'PT429', message: 'display_limit_reached' }, 429, 'content_limit_reached'], [{ code: 'XX000', message: 'Private detail' }, 503, 'content_result_uncertain']];
  for (const [error, status, code] of cases) {
    const h = harness({ rpc: { data: null, error } }); const x = await h.run({ action: 'set_expert_review', itemId: 'course-neck', seq: 1, reviewed: false });
    assert.deepEqual([x.status, x.body.error], [status, code], code); assert.ok(!JSON.stringify(x.body).includes('Private detail'));
  }
});
test('read_expert_review is Owner data: validated, actor from the token, rows only', async () => {
  for (const body of [{ action: 'read_expert_review' }, { action: 'read_expert_review', itemId: 'Bad Id' }, { action: 'read_expert_review', itemId: 'course-neck', extra: 1 }, { action: 'read_expert_review', itemId: 'course-neck', actorId: actor }]) {
    const h = harness(); assert.deepEqual([(await h.run(body)).status, h.calls.length], [400, 0]);
  }
  const rows = [{ seq: 2, content_hash: 'a'.repeat(64), reviewed: true, expert_name: 'Chuyên gia thử nghiệm', updated_at: '2026-11-30T00:00:00Z' }];
  const ok = harness({ rpc: { data: { rows }, error: null } }); const r = await ok.run({ action: 'read_expert_review', itemId: 'course-neck' });
  assert.deepEqual([r.status, ok.calls[0].name, ok.calls[0].args.p_actor_id, ok.calls[0].args.p_item_id, r.body.rows.length], [200, 'mcy_content_expert_read', actor, 'course-neck', 1]);
  const denied = harness({ rpc: { data: null, error: { code: '42501', message: 'owner_access_required' } } }); const d = await denied.run({ action: 'read_expert_review', itemId: 'course-neck' });
  assert.deepEqual([d.status, d.body.error], [403, 'owner_access_required']);
  const unauth = harness({ identity: false }); assert.equal((await unauth.run({ action: 'read_expert_review', itemId: 'course-neck' }, false)).status, 401);
});

// PR A of plan 2026-12-26-bai-doc-moi-giang-vien: a teacher creates a reading unit (text only), discards a draft; the Owner purges.
function draft(){return {title:'Bài đọc thử',intro:'Giới thiệu ngắn',stopGuidance:'Dừng lại nếu thấy đau',steps:[{id:'step-1',order:1,title:'Bước một',body:'Thở đều và nhẹ nhàng.'}]};}
function createBody(patch={},unit=draft()){return {action:'save_content',kind:'reading_unit',title:unit.title,payload:unit,expectedSeq:0,...patch};}
const ENV={MCY_TEACHER_NEW_READING_ENABLED:'true'};
test('a new reading unit needs the Edge switch, text only, and the server adds identity, language and an empty media list',async()=>{
  const off=harness();assert.deepEqual([(await off.run(createBody())).status,off.calls.length],[403,0]);
  const wrong=harness({env:{MCY_TEACHER_NEW_READING_ENABLED:'yes'}});assert.equal((await wrong.run(createBody())).status,403);
  const h=harness({env:ENV,rpc:name=>name==='mcy_content_save_version'?{data:{item_id:'reading-0123456789abcdef',seq:1,kind:'reading_unit'},error:null}:undefined});
  const r=await h.run(createBody());
  assert.equal(r.status,200);assert.deepEqual(h.calls.map(c=>c.name),['mcy_content_save_version']);
  const a=h.calls[0].args;
  assert.deepEqual([a.p_actor_id,a.p_item_id,a.p_expected_seq,a.p_kind],[actor,null,0,'reading_unit']);
  assert.match(a.p_payload.unitId,/^reading-[0-9a-f]{16}$/);
  assert.deepEqual([a.p_payload.revision,a.p_payload.locale,a.p_payload.productionStatus,a.p_payload.media],['r1','vi-VN','media_draft',[]]);
  assert.equal(validReadingUnit(a.p_payload),true);
  // Whatever the client claims about identity or media is dropped or refused, never stored.
  const sneaky=draft();sneaky.steps[0].mediaIds=['m1'];sneaky.steps[0].entry='tư thế';sneaky.steps[0].exit='tư thế';
  const s=harness({env:ENV,rpc:name=>name==='mcy_content_save_version'?{data:{item_id:'reading-0123456789abcdef',seq:1},error:null}:undefined});
  assert.equal((await s.run(createBody({},sneaky))).status,200);
  assert.deepEqual(Object.keys(s.calls[0].args.p_payload.steps[0]).sort(),['body','id','order','title']);
  const withId={...draft(),unitId:'reading-cobra',media:[{id:'x'}]};
  const forged=harness({env:ENV,rpc:name=>name==='mcy_content_save_version'?{data:{item_id:'reading-0123456789abcdef',seq:1},error:null}:undefined});
  await forged.run(createBody({},withId));
  assert.ok(forged.calls.length===0||(forged.calls[0].args.p_payload.unitId!=='reading-cobra'&&forged.calls[0].args.p_payload.media.length===0));
});
test('a new reading unit is refused before any database call when it is not well-formed',async()=>{
  const bad=[createBody({expectedSeq:1}),createBody({title:' '}),createBody({title:'Khác tiêu đề'}),createBody({},{...draft(),stopGuidance:''}),createBody({},{...draft(),steps:[]}),
    createBody({},{...draft(),steps:[{id:'step-1',order:2,title:'t',body:'b'}]}),createBody({},{...draft(),intro:'<b>x</b>'}),createBody({},{...draft(),intro:'Xem https://example.invalid'}),
    createBody({},{...draft(),steps:[{id:'Bad Id',order:1,title:'t',body:'b'}]}),createBody({payload:[]}),createBody({payload:'x'}),createBody({},{...draft(),steps:Array.from({length:41},(_,i)=>({id:`s${i}`,order:i+1,title:'t',body:'b'}))}),
    createBody({actorId:actor}),createBody({itemId:null,expectedSeq:2})];
  for(const body of bad){const h=harness({env:ENV});const r=await h.run(body);assert.ok([400,403].includes(r.status),JSON.stringify(body).slice(0,120));assert.equal(h.calls.length,0,JSON.stringify(body).slice(0,120));}
});
test('discard_draft, discard_preview and purge_content validate, send the verified actor and map refusals to stable codes',async()=>{
  for(const body of [{action:'discard_draft'},{action:'discard_draft',itemId:'Bad Id',expectedSeq:1},{action:'discard_draft',itemId:'reading-x',expectedSeq:0},{action:'discard_draft',itemId:'reading-x',expectedSeq:'1'},{action:'discard_draft',itemId:'reading-x',expectedSeq:1,actorId:actor},
    {action:'discard_preview'},{action:'discard_preview',itemId:'Bad Id'},{action:'discard_preview',itemId:'reading-x',extra:1},{action:'purge_content'},{action:'purge_content',itemId:'Bad Id'},{action:'purge_content',itemId:'reading-x',expectedSeq:1}]){
    const h=harness();assert.deepEqual([(await h.run(body)).status,h.calls.length],[400,0],JSON.stringify(body));
  }
  const d=harness({rpc:{data:{item_id:'reading-x',versions_removed:2,removed_item:true,latest_seq:0},error:null}});
  const dr=await d.run({action:'discard_draft',itemId:'reading-x',expectedSeq:2});
  assert.deepEqual([dr.status,d.calls[0].name,d.calls[0].args,dr.body.receipt.removed_item],[200,'mcy_content_discard_draft',{p_actor_id:actor,p_item_id:'reading-x',p_expected_seq:2},true]);
  const p=harness({rpc:{data:{item_id:'reading-x',latest_seq:2,sent_seq:0,drafts:2,removes_item:true},error:null}});
  const pr=await p.run({action:'discard_preview',itemId:'reading-x'});assert.deepEqual([pr.status,p.calls[0].name,pr.body.preview.drafts],[200,'mcy_content_discard_preview',2]);
  const u=harness({rpc:{data:{item_id:'reading-x',versions_removed:1},error:null}});
  const ur=await u.run({action:'purge_content',itemId:'reading-x'});assert.deepEqual([ur.status,u.calls[0].name,u.calls[0].args,ur.body.receipt.versions_removed],[200,'mcy_content_purge',{p_actor_id:actor,p_item_id:'reading-x'},1]);
  const cases=[[{code:'PT409',message:'content_conflict'},409,'content_conflict'],[{code:'PT409',message:'content_has_history'},409,'content_has_history'],[{code:'PT409',message:'content_was_shown'},409,'content_was_shown'],
    [{code:'22023',message:'content_not_draft'},409,'content_not_draft'],[{code:'22023',message:'content_item_not_found'},404,'content_item_not_found'],[{code:'22023',message:'content_kind_mismatch'},400,'invalid_content'],
    [{code:'42501',message:'owner_access_required'},403,'owner_access_required'],[{code:'42501',message:'content_access_required'},403,'content_access_required'],[{code:'PT429',message:'content_limit_reached'},429,'content_limit_reached'],
    [{code:'XX000',message:'Private detail'},503,'content_result_uncertain']];
  for(const [error,status,code] of cases)for(const body of [{action:'discard_draft',itemId:'reading-x',expectedSeq:1},{action:'purge_content',itemId:'reading-x'}]){
    const h=harness({rpc:{data:null,error}});const x=await h.run(body);assert.deepEqual([x.status,x.body.error],[status,code],code);assert.ok(!JSON.stringify(x.body).includes('Private detail'));
  }
});
test('list_content reports whether the new-reading switch is on, and nothing else about the environment',async()=>{
  const on=harness({env:ENV,rpc:{data:{role:'teacher',items:[]},error:null}});assert.equal((await on.run({action:'list_content'})).body.newReadingEnabled,true);
  const off=harness({rpc:{data:{role:'teacher',items:[]},error:null}});assert.equal((await off.run({action:'list_content'})).body.newReadingEnabled,false);
});
