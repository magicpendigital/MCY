import assert from 'node:assert/strict';
import test from 'node:test';
import {createOwnerControlPlaneHandler} from '../supabase/functions/_shared/ownerControlPlane.ts';
import {buildManifest, syncContentSnapshot, publishSnapshotConverging, republishSnapshot, PUBLISH_ATTEMPTS, EDITORS_CHOICE_LABEL, MCY_TEACHER_LABEL} from '../supabase/functions/_shared/contentPublication.ts';
import {videoCatalogItems} from '../supabase/functions/_shared/videoCatalogCandidates.ts';
const actor='56000000-0000-4000-8000-000000000001';
const display=()=>({discover_order:['editors_choice','video_groups','quick_find','reading'],policies:{show_teacher_names:true,ai_image_label:true},editors_choice:[]});
const lesson=(id,patch={})=>({item_id:id,kind:'video_lesson',seq:1,content_hash:'a'.repeat(64),title:'Fictional '+id,payload:{youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait'},author_kind:'mcy',origin:'authored',author_label:null,...patch});
const group=(id,lessonIds,patch={})=>({item_id:id,kind:'course_group',seq:1,content_hash:'b'.repeat(64),title:'Fictional group',payload:{summary:'Fictional group summary',lessonIds},author_kind:'mcy',origin:'authored',author_label:null,...patch});
const source=(items,d=display())=>({display:d,display_version:1,items});

test('the manifest projects only whitelisted fields and decides bylines at publish time (a teacher without a verified page gets none)',()=>{
  const m=buildManifest(source([lesson('video-a'),lesson('video-t',{author_kind:'teacher',author_label:'Fictional teacher'}),lesson('video-i',{origin:'imported'}),group('group-x',['video-a','video-t','video-i'])]),new Date('2026-11-09T00:00:00Z'));
  assert.deepEqual([m.v,m.generated_at,m.groups.length,m.lessons.length],[1,'2026-11-09T00:00:00.000Z',1,3]);
  assert.deepEqual(Object.fromEntries(m.lessons.map(l=>[l.id,l.byline])),{'video-a':EDITORS_CHOICE_LABEL,'video-t':null,'video-i':null});
  assert.deepEqual(Object.keys(m.lessons[0]).sort(),['byline','caption_languages','captions_verified','duration','id','orientation','summary','title','youtube_id']);
  assert.deepEqual(Object.keys(m.groups[0]).sort(),['byline','id','lesson_ids','summary','title']);
  assert.ok(!JSON.stringify(m).includes('content_hash')&&!JSON.stringify(m).includes('author_kind'));
});
test('a teacher name is never published when the policy is off or the profile is not active; imported content has no byline',()=>{
  const off=display();off.policies.show_teacher_names=false;
  assert.equal(buildManifest(source([lesson('video-t',{author_kind:'teacher',author_label:'Fictional teacher'}),group('group-x',['video-t'])],off)).lessons[0].byline,null);
  assert.equal(buildManifest(source([lesson('video-t',{author_kind:'teacher',author_label:null}),group('group-x',['video-t'])])).lessons[0].byline,null);
  assert.equal(buildManifest(source([lesson('video-t',{author_kind:'teacher',author_label:'   '}),group('group-x',['video-t'])])).lessons[0].byline,null);
});
test('groups without shown lessons, invalid payloads and internal wording are left out, and editor slots keep only published ids',()=>{
  const d=display();d.editors_choice=['video-a','group-x','group-ghost','video-orphan'];
  const m=buildManifest(source([lesson('video-a'),lesson('video-orphan'),lesson('video-bad',{payload:{youtubeId:'x'}}),lesson('video-draftword',{title:'Bản nháp chưa duyệt'}),
    group('group-x',['video-a','video-missing']),group('group-empty',['video-missing']),group('group-word',['video-a'],{title:'Brief of the progression'})],d));
  assert.deepEqual(m.groups.map(g=>g.id),['group-x']);
  assert.deepEqual(m.groups[0].lesson_ids,['video-a']);
  assert.deepEqual(m.lessons.map(l=>l.id),['video-a']);
  assert.deepEqual(m.display.editors_choice,['video-a','group-x']);
  assert.deepEqual(buildManifest(source([])).groups,[]);
});
test('the bundled catalogue imported as MCY content publishes without bylines and with the three groups',()=>{
  const items=videoCatalogItems.map(c=>({item_id:c.id,kind:c.kind,seq:1,content_hash:'c'.repeat(64),title:c.title,payload:c.payload,author_kind:'mcy',origin:'imported',author_label:null}));
  const m=buildManifest(source(items));
  assert.deepEqual([m.groups.length,m.lessons.length,m.lessons.every(l=>l.byline===null)],[3,38,true]);
});
test('sync writes one manifest, reports failures without throwing, and an empty manifest withdraws everything',async()=>{
  const calls=[];
  const storage={from:bucket=>({upload:async(path,body,options)=>{calls.push({bucket,path,body,options});return {data:{},error:null};}})};
  const ok=await syncContentSnapshot(storage,source([lesson('video-a'),group('group-x',['video-a'])]));
  assert.deepEqual([ok.ok,ok.groups,ok.lessons,calls.length,calls[0].bucket,calls[0].path,calls[0].options],[true,1,1,1,'content-published','manifest.json',{contentType:'application/json',cacheControl:'60',upsert:true}]);
  assert.equal(JSON.parse(calls[0].body).v,1);
  const empty=await syncContentSnapshot(storage,source([]));assert.deepEqual([empty.ok,empty.groups],[true,0]);
  assert.deepEqual(await syncContentSnapshot(undefined,source([])),{ok:false,error:'storage_unavailable'});
  assert.deepEqual(await syncContentSnapshot({from:()=>({})},source([])),{ok:false,error:'storage_unavailable'});
  assert.deepEqual(await syncContentSnapshot({from:()=>({upload:async()=>({data:null,error:{message:'Private detail'}})})},source([])),{ok:false,error:'write_failed'});
  assert.deepEqual(await syncContentSnapshot({from:()=>({upload:async()=>{throw new Error('Private detail');}})},source([])),{ok:false,error:'write_failed'});
});

// K1 (15/12/2026): overlapping publishes must not leave the older snapshot in the bucket.
function raceServer(snapshots,options={}){
  const reads=[];const writes=[];let i=0;
  return {reads,writes,server:{
    storage:{from:()=>({upload:async(path,body)=>{writes.push(JSON.parse(body));return {data:{},error:options.uploadError?{message:'x'}:null};}})},
    rpc:async(name,args)=>{reads.push([name,args]);if(options.failVerify&&reads.length>1)return {data:null,error:{code:'XX000'}};const next=snapshots[Math.min(i,snapshots.length-1)];i+=1;return {data:next,error:null};},
  }};
}
const withLesson=(id)=>source([lesson(id),group('group-x',[id])]);
const ids=(m)=>m.lessons.map(l=>l.id);
test('K1: a stable snapshot is written once and verified by one extra read',async()=>{
  const r=raceServer([withLesson('video-a')]);
  const out=await publishSnapshotConverging(r.server,'mcy_content_snapshot',actor);
  assert.deepEqual([out.ok,r.writes.length,r.reads.length,r.reads[0]],[true,1,2,['mcy_content_snapshot',{p_actor_id:actor}]]);
  assert.equal(await republishSnapshot(r.server,'mcy_content_snapshot',actor),true);
});
test('K1: when the database moved on between the read and the write, the newer snapshot is written over the older one',async()=>{
  // Publish A read the old snapshot; by the time it verifies, the database holds the new one.
  const r=raceServer([withLesson('video-old'),withLesson('video-new'),withLesson('video-new')]);
  const out=await publishSnapshotConverging(r.server,'mcy_content_snapshot',actor);
  assert.equal(out.ok,true);
  assert.deepEqual(r.writes.map(ids),[['video-old'],['video-new']]);
  assert.equal(ids(r.writes.at(-1))[0],'video-new','the last write is the newest snapshot');
  assert.equal(r.reads.length,3);
});
test('K1: a snapshot that keeps changing stops after the attempt limit and reports not synced instead of claiming success',async()=>{
  const r=raceServer(['a','b','c','d','e','f'].map(x=>withLesson('video-'+x)));
  const out=await publishSnapshotConverging(r.server,'mcy_content_snapshot',actor);
  assert.deepEqual([out.ok,r.writes.length,PUBLISH_ATTEMPTS],[false,PUBLISH_ATTEMPTS,3]);
  assert.equal(await republishSnapshot(raceServer(['a','b','c','d','e','f'].map(x=>withLesson('video-'+x))).server,'mcy_teacher_snapshot_refresh',actor),false);
});
test('K1: the timestamp alone never counts as a change; a failed verifying read or a failed write is reported without detail',async(t)=>{
  // The clock is moved a second on every read, so the written and the verifying manifest carry different generated_at.
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,11,15)});
  const same=raceServer([withLesson('video-a')]);
  const read=same.server.rpc;same.server.rpc=async(...args)=>{t.mock.timers.tick(1000);return read(...args);};
  assert.equal((await publishSnapshotConverging(same.server,'mcy_content_snapshot',actor)).ok,true);
  assert.equal(same.writes.length,1);
  assert.equal(same.writes[0].generated_at,'2026-12-15T00:00:01.000Z');
  t.mock.timers.reset();
  const noVerify=raceServer([withLesson('video-a')],{failVerify:true});
  assert.deepEqual(await publishSnapshotConverging(noVerify.server,'mcy_content_snapshot',actor),{ok:false,error:'write_failed'});
  const badWrite=raceServer([withLesson('video-a')],{uploadError:true});
  assert.deepEqual(await publishSnapshotConverging(badWrite.server,'mcy_content_snapshot',actor),{ok:false,error:'write_failed'});
  assert.equal(badWrite.reads.length,1,'no verifying read after a failed write');
  assert.equal(await publishSnapshotConverging({rpc:async()=>({data:withLesson('video-a'),error:null})},'mcy_content_snapshot',actor),undefined,'no Storage in this runtime');
  const first=raceServer([withLesson('video-a')]);
  assert.equal((await publishSnapshotConverging(first.server,'mcy_content_snapshot',actor,withLesson('video-a'))).ok,true);
  assert.equal(first.reads.length,1,'a caller-supplied first snapshot skips the first read');
});

function harness(options={}) {
  const calls=[];const uploads=[];
  const storage=options.noStorage?undefined:{from:bucket=>({upload:async(path,body)=>{uploads.push({bucket,path,body});return {data:{},error:options.uploadError?{message:'x'}:null};}})};
  const handler=createOwnerControlPlaneHandler({
    env:key=>key==='SUPABASE_URL'?'https://mhumbczqrzutdnraafhs.supabase.co':undefined,
    clients:()=>({user:{auth:{getUser:async()=>({data:{user:{id:actor,email_confirmed_at:'2026-10-01'}},error:null})}},server:{storage,rpc:async(name,args)=>{calls.push({name,args});const out=options.rpc?.(name,args);return out??{data:{item_id:'video-x',seq:1,unchanged:false},error:null};}}}),
    readModels:async()=>{throw new Error('no provider');},readJson:r=>r.json(),isBodyTooLarge:()=>false,isBodyTimeout:()=>false
  });
  return {calls,uploads,run:async body=>{const r=await handler(new Request('https://edge.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer fictional-only'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};}};
}
const snapshotRpc=name=>name==='mcy_content_snapshot'?{data:source([lesson('video-a'),group('group-x',['video-a'])]),error:null}:undefined;
test('changing what is shown republishes the snapshot, and a publishing failure never undoes the saved change',async()=>{
  const vis=harness({rpc:snapshotRpc});const r=await vis.run({action:'set_visibility',itemId:'video-a',seq:1,visible:true});
  assert.deepEqual([r.status,r.body.snapshotSynced,vis.calls.map(c=>c.name),vis.uploads.length,vis.uploads[0].path],[200,true,['mcy_content_set_visibility','mcy_content_snapshot','mcy_content_snapshot'],1,'manifest.json']);
  const failed=harness({rpc:snapshotRpc,uploadError:true});const f=await failed.run({action:'set_visibility',itemId:'video-a',seq:1,visible:true});
  assert.deepEqual([f.status,f.body.snapshotSynced],[200,false]);
  const none=harness({rpc:snapshotRpc,noStorage:true});assert.equal((await none.run({action:'set_visibility',itemId:'video-a',seq:1,visible:true})).body.snapshotSynced,undefined);
  const bad=harness({rpc:name=>name==='mcy_content_snapshot'?{data:null,error:{code:'XX000',message:'Private detail'}}:undefined});assert.equal((await bad.run({action:'set_visibility',itemId:'video-a',seq:1,visible:true})).body.snapshotSynced,false);
  const refused=harness({rpc:name=>name==='mcy_content_set_visibility'?{data:null,error:{code:'22023',message:'content_not_approved'}}:undefined});
  assert.deepEqual([(await refused.run({action:'set_visibility',itemId:'video-a',seq:1,visible:true})).status,refused.uploads.length],[409,0]);
  const config={...display(),review_rules:Object.fromEntries(['video_lesson','course_group','reading_unit','screen_text'].map(k=>[k,{owner_self_review:true}]))};
  const saved=harness({rpc:snapshotRpc});const d=await saved.run({action:'save_display',expectedVersion:1,config});
  assert.deepEqual([d.status,d.body.snapshotSynced],[200,true]);
});
test('sync_content_snapshot is explicit, owner-checked in the database and never leaks details',async()=>{
  const ok=harness({rpc:snapshotRpc});assert.deepEqual((await ok.run({action:'sync_content_snapshot'})).body,{synced:true,groups:1,lessons:1});
  assert.equal((await harness({noStorage:true}).run({action:'sync_content_snapshot'})).status,503);
  const denied=harness({rpc:()=>({data:null,error:{code:'42501',message:'owner_access_required'}})});assert.deepEqual([(await denied.run({action:'sync_content_snapshot'})).status,denied.uploads.length],[403,0]);
  assert.equal((await harness().run({action:'sync_content_snapshot',extra:1})).status,400);
});
test('author notes validate input and pass only the verified actor',async()=>{
  const bad=[{action:'save_author_note',itemId:'video-x',seq:1,note:'  '},{action:'save_author_note',itemId:'video-x',seq:0,note:'ok'},{action:'save_author_note',itemId:'Bad Id',seq:1,note:'ok'},{action:'save_author_note',itemId:'video-x',seq:1,note:'x'.repeat(1001)},{action:'save_author_note',itemId:'video-x',seq:1,note:'ok',actorId:actor},{action:'read_author_notes'},{action:'read_author_notes',itemId:'Bad Id'}];
  for(const body of bad){const h=harness();assert.deepEqual([(await h.run(body)).status,h.calls.length],[400,0]);}
  const h=harness({rpc:name=>name==='mcy_content_notes_read'?{data:{notes:[{seq:1,note:'Fix it',at:'2026-11-09T00:00:00Z'}]},error:null}:undefined});
  const r=await h.run({action:'read_author_notes',itemId:'video-x'});assert.deepEqual([r.status,r.body.notes.length,h.calls[0].args.p_actor_id],[200,1,actor]);
  const w=harness();const s=await w.run({action:'save_author_note',itemId:'video-x',seq:2,note:'  Please shorten.  '});assert.deepEqual([s.status,w.calls[0].name,w.calls[0].args.p_note,w.calls[0].args.p_seq,w.calls[0].args.p_actor_id],[200,'mcy_content_note_save','Please shorten.',2,actor]);
  const forbidden=harness({rpc:()=>({data:null,error:{code:'42501',message:'Private detail'}})});const x=await forbidden.run({action:'read_author_notes',itemId:'video-x'});assert.deepEqual([x.status,x.body.error],[403,'content_access_required']);
});
test('explicit browse areas are published when valid and make a lesson invalid when not',()=>{
  const m=buildManifest(source([lesson('video-a',{payload:{youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait',areas:['neck-shoulders','back']}}),
    lesson('video-none',{payload:{youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait',areas:[]}}),
    lesson('video-bad',{payload:{youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait',areas:['made-up']}}),
    lesson('video-dup',{payload:{youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait',areas:['back','back']}}),
    lesson('video-plain'),group('group-x',['video-a','video-none','video-bad','video-dup','video-plain'])]));
  assert.deepEqual(m.lessons.map(l=>l.id),['video-a','video-none','video-plain']);
  assert.deepEqual(Object.fromEntries(m.lessons.map(l=>[l.id,l.areas])),{'video-a':['neck-shoulders','back'],'video-none':[],'video-plain':undefined});
});

const screenText=(id,locale,entries,patch={})=>({item_id:id,kind:'screen_text',seq:1,content_hash:'d'.repeat(64),title:'Fictional screen text',payload:{locale,entries},author_kind:'mcy',origin:'authored',author_label:null,...patch});
test('screen texts publish only unlocked keys per locale, first item wins, and never with internal wording',()=>{
  const m=buildManifest(source([lesson('video-a'),group('group-x',['video-a']),
    screenText('text-a','vi-VN',{'discover.freeCourses':'Từ kênh của chúng tôi','discover.courseStatus':'Xem các bài'}),
    screenText('text-b','vi-VN',{'discover.freeCourses':'Bị bỏ vì bản đầu thắng','course.lessonsHeading':'Các bài'}),
    screenText('text-en','en-US',{'discover.freeCoursesLead':'Open a group to see lessons'}),
    screenText('text-locked','vi-VN',{'welcome.quote':'Không được đổi'}),
    screenText('text-word','vi-VN',{'course.lessonsHeading':'Bản nháp chưa duyệt'})]));
  assert.deepEqual(m.screens,{'vi-VN':{'discover.freeCourses':'Từ kênh của chúng tôi','discover.courseStatus':'Xem các bài','course.lessonsHeading':'Các bài'},'en-US':{'discover.freeCoursesLead':'Open a group to see lessons'}});
  assert.ok(!JSON.stringify(m).includes('welcome.quote'));
});
test('a snapshot without screen texts has no screens field, so the app keeps its own wording',()=>{
  assert.equal('screens' in buildManifest(source([lesson('video-a'),group('group-x',['video-a'])])),false);
  assert.equal('screens' in buildManifest(source([lesson('video-a'),group('group-x',['video-a']),screenText('text-locked','vi-VN',{'welcome.quote':'x'})])),false);
});

// Wave B3: teacher pages. Fictional teachers only; fixtures, not role or staging evidence.
const page=(ref,patch={})=>({ref,name:'Fictional Teacher',tagline:'Fictional calm practice',story:'Fictional story',style:'Gentle',suited_for:'Beginners',cautions:'Stop when it hurts',
  years_teaching:6,languages:['vi'],expertise:['gentle','breath'],intro_video_id:'BBBBBBBBBBB',verified:true,verified_month:'2026-11',...patch});
const tLesson=(id,ref,patch={})=>lesson(id,{author_kind:'teacher',author_label:'Fictional Teacher',author_ref:ref,...patch});
const withTeachers=(items,teachers,d=display())=>({...source(items,d),teachers});
test('teacher pages publish only allow-listed keys, linked from shown content, and bylines carry the page reference',()=>{
  const leak={...page('t-aaaaaaaaaaaa'),email:'teacher@example.invalid',social_links:[{url:'https://x.invalid'}],teacher_id:'59300000-0000-4000-8000-000000000002',owner_note:'internal',certificates:[{title:'RYT'}]};
  const m=buildManifest(withTeachers([tLesson('video-t','t-aaaaaaaaaaaa'),group('group-t',['video-t'],{author_kind:'teacher',author_label:'Fictional Teacher',author_ref:'t-aaaaaaaaaaaa'})],
    [leak,page('t-bbbbbbbbbbbb')]));
  assert.deepEqual(m.teachers.map(t=>t.ref),['t-aaaaaaaaaaaa'],'a page no shown content links to is not published');
  assert.deepEqual(Object.keys(m.teachers[0]).sort(),['cautions','expertise','intro_video_id','languages','name','portrait','ref','story','style','suited_for','tagline','verified','verified_month','years_teaching']);
  assert.equal(m.teachers[0].portrait,null);   // wave B4: absent in the source = no portrait
  assert.deepEqual([m.lessons[0].teacher_ref,m.groups[0].teacher_ref],['t-aaaaaaaaaaaa','t-aaaaaaaaaaaa']);
  const text=JSON.stringify(m);
  for(const secret of ['example.invalid','59300000','internal','RYT','x.invalid']) assert.equal(text.includes(secret),false,secret);
});
test('with teacher names off there are no pages and no references; a page that fails a check is dropped with its links',()=>{
  const off={...display(),policies:{show_teacher_names:false,ai_image_label:true}};
  const hidden=buildManifest(withTeachers([tLesson('video-t','t-aaaaaaaaaaaa'),group('group-x',['video-t'])],[page('t-aaaaaaaaaaaa')],off));
  assert.deepEqual(['teachers' in hidden,'teacher_ref' in hidden.lessons[0],hidden.lessons[0].byline],[false,false,null]);
  for(const bad of [page('t-aaaaaaaaaaaa',{tagline:''}),page('t-aaaaaaaaaaaa',{story:'<script>'}),page('t-aaaaaaaaaaaa',{years_teaching:61}),page('t-aaaaaaaaaaaa',{intro_video_id:'bad'}),
    page('T-AAAA'),page('t-aaaaaaaaaaaa',{verified:'yes'}),page('t-aaaaaaaaaaaa',{verified_month:'11/2026'}),page('t-aaaaaaaaaaaa',{portrait:'../x.jpg'}),page('t-aaaaaaaaaaaa',{portrait:'A'.repeat(32)+'.jpg'}),page('t-aaaaaaaaaaaa',{tagline:'Bản nháp chưa duyệt'})]){
    const m=buildManifest(withTeachers([tLesson('video-t','t-aaaaaaaaaaaa'),group('group-x',['video-t'])],[bad]));
    assert.deepEqual(['teachers' in m,'teacher_ref' in m.lessons[0],m.lessons[0].byline],[false,false,null],JSON.stringify(bad));
  }
  const odd=buildManifest(withTeachers([tLesson('video-t','t-aaaaaaaaaaaa'),group('group-x',['video-t'])],[page('t-aaaaaaaaaaaa',{expertise:['gentle','unknown'],languages:['vi','fr']})]));
  const pic=buildManifest(withTeachers([tLesson('video-t','t-aaaaaaaaaaaa'),group('group-x',['video-t'])],[page('t-aaaaaaaaaaaa',{portrait:'b'.repeat(32)+'.jpg'})]));
  assert.equal(pic.teachers[0].portrait,'b'.repeat(32)+'.jpg');
  assert.deepEqual([odd.teachers[0].verified_month,odd.teachers[0].expertise,odd.teachers[0].languages],['2026-11',['gentle'],['vi']]);
  const mcy=buildManifest(withTeachers([lesson('video-a',{author_ref:'t-aaaaaaaaaaaa'}),group('group-x',['video-a'])],[page('t-aaaaaaaaaaaa')]));
  assert.deepEqual(['teachers' in mcy,'teacher_ref' in mcy.lessons[0]],[false,false],'MCY content never links to a teacher page');
});
test('Owner rule 3/12: a teacher without an accepted certificate is not shown at all (no byline, no page, no reference); another teacher with one still is',()=>{
  const items=[tLesson('video-ok','t-aaaaaaaaaaaa'),tLesson('video-no','t-bbbbbbbbbbbb',{author_label:'Unverified Teacher'}),lesson('video-a'),
    group('group-ok',['video-ok'],{author_kind:'teacher',author_label:'Fictional Teacher',author_ref:'t-aaaaaaaaaaaa'}),
    group('group-no',['video-no','video-a'],{author_kind:'teacher',author_label:'Unverified Teacher',author_ref:'t-bbbbbbbbbbbb'})];
  const m=buildManifest(withTeachers(items,[page('t-aaaaaaaaaaaa'),page('t-bbbbbbbbbbbb',{name:'Unverified Teacher',verified:false,verified_month:null})]));
  assert.deepEqual(m.teachers.map(t=>t.ref),['t-aaaaaaaaaaaa']);
  assert.deepEqual(Object.fromEntries(m.lessons.map(l=>[l.id,[l.byline,l.teacher_ref??null]])),{'video-ok':['Fictional Teacher','t-aaaaaaaaaaaa'],'video-no':[null,null],'video-a':[EDITORS_CHOICE_LABEL,null]});
  assert.deepEqual(m.groups.map(g=>[g.id,g.byline,g.teacher_ref??null]),[['group-ok','Fictional Teacher','t-aaaaaaaaaaaa'],['group-no',null,null]]);
  assert.equal(JSON.stringify(m).includes('Unverified Teacher'),false,'the name of a teacher without a certificate never reaches the manifest');
  // The snapshot does not say why: a teacher whose page is absent from the snapshot (no approved profile) is also unnamed.
  const bare=buildManifest(withTeachers([tLesson('video-x',null,{author_label:'Unverified Teacher'}),group('group-x',['video-x'])],[]));
  assert.deepEqual([bare.lessons[0].byline,'teacher_ref' in bare.lessons[0]],[null,false]);
});
test('LC3d Q3: byline_mcy_teacher shows "Giảng viên MCY" (names on) or nothing (names off), never the old name, "MCY biên soạn" or a page link; absent keeps the old rule',()=>{
  const items=[lesson('video-moved',{byline_mcy_teacher:true}),tLesson('video-ended','t-aaaaaaaaaaaa',{author_label:'Ended Teacher',byline_mcy_teacher:true}),
    tLesson('video-live','t-bbbbbbbbbbbb',{byline_mcy_teacher:false}),lesson('video-mcy',{byline_mcy_teacher:false}),lesson('video-old'),
    group('group-moved',['video-moved','video-ended','video-live','video-mcy','video-old'],{byline_mcy_teacher:true})];
  const m=buildManifest(withTeachers(items,[page('t-aaaaaaaaaaaa',{name:'Ended Teacher'}),page('t-bbbbbbbbbbbb')]));
  assert.equal(MCY_TEACHER_LABEL,'Giảng viên MCY');
  assert.deepEqual(Object.fromEntries(m.lessons.map(l=>[l.id,[l.byline,l.teacher_ref??null]])),{'video-moved':[MCY_TEACHER_LABEL,null],'video-ended':[MCY_TEACHER_LABEL,null],
    'video-live':['Fictional Teacher','t-bbbbbbbbbbbb'],'video-mcy':[EDITORS_CHOICE_LABEL,null],'video-old':[EDITORS_CHOICE_LABEL,null]});
  assert.deepEqual([m.groups[0].byline,m.groups[0].teacher_ref??null],[MCY_TEACHER_LABEL,null]);
  assert.deepEqual(m.teachers.map(t=>t.ref),['t-bbbbbbbbbbbb'],'the ended teacher page is no longer linked, so it is not published');
  assert.equal(JSON.stringify(m).includes('Ended Teacher'),false);
  const off={...display(),policies:{show_teacher_names:false,ai_image_label:true}};
  const quiet=buildManifest(withTeachers(items,[page('t-aaaaaaaaaaaa')],off));
  assert.deepEqual(Object.fromEntries(quiet.lessons.map(l=>[l.id,l.byline])),{'video-moved':null,'video-ended':null,'video-live':null,'video-mcy':EDITORS_CHOICE_LABEL,'video-old':EDITORS_CHOICE_LABEL});
  assert.equal(quiet.groups[0].byline,null);
  for(const odd of ['true',1,null]) assert.equal(buildManifest(source([lesson('video-x',{byline_mcy_teacher:odd}),group('g',['video-x'])])).lessons[0].byline,EDITORS_CHOICE_LABEL,String(odd));
});
test('approving a profile and deciding a certificate republish the snapshot; a refused decision does not',async()=>{
  const teacher='59300000-0000-4000-8000-000000000002';
  const rpc=name=>name==='mcy_content_snapshot'||name==='mcy_teacher_snapshot_refresh'?{data:withTeachers([tLesson('video-t','t-aaaaaaaaaaaa'),group('group-x',['video-t'])],[page('t-aaaaaaaaaaaa')]),error:null}
    :{data:{seq:2,decision:'approved',id:'59300000-0000-4000-8000-0000000000c1',badge:{on:false}},error:null};
  const a=harness({rpc});const r=await a.run({action:'owner_profile_decide',teacherId:teacher,seq:2,decision:'approved'});
  assert.deepEqual([r.status,r.body.snapshotSynced,a.calls.map(c=>c.name),JSON.parse(a.uploads[0].body).teachers[0].ref],[200,true,['mcy_owner_teacher_profile_decide','mcy_content_snapshot','mcy_content_snapshot'],'t-aaaaaaaaaaaa']);
  const c=harness({rpc});const cr=await c.run({action:'owner_profile_decide',teacherId:teacher,seq:2,decision:'changes_requested',note:'Fictional note'});
  assert.deepEqual([cr.status,cr.body.published,c.uploads.length],[200,false,0]);
  const d=harness({rpc});const dr=await d.run({action:'owner_certificate_decide',teacherId:teacher,certificateId:'59300000-0000-4000-8000-0000000000c1',decision:'revoked',note:''});
  assert.deepEqual([dr.status,dr.body.snapshotSynced,d.calls.map(x=>x.name)],[200,true,['mcy_owner_teacher_certificate_decide','mcy_content_snapshot','mcy_content_snapshot']]);
  const refused=harness({rpc:name=>name==='mcy_owner_teacher_profile_decide'?{data:null,error:{code:'PT409',message:'x'}}:rpc(name)});
  assert.deepEqual([(await refused.run({action:'owner_profile_decide',teacherId:teacher,seq:2,decision:'approved'})).status,refused.uploads.length],[409,0]);
});
