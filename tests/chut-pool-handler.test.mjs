// CL4 (plan 2026-12-14-chut-lesson-pool): the Edge side of the Chút lesson pool. Fixtures, not role or staging evidence.
// Part 1: the three owner actions validate first, send the verified actor, never take an actor or a version from the body, map database
// refusals to stable codes and rebuild the public snapshot after a switch. Part 2: the manifest carries `labels` for exactly the lessons
// the database marked chut_pool, only when complete and well formed.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createOwnerControlPlaneHandler} from '../supabase/functions/_shared/ownerControlPlane.ts';
import {buildManifest} from '../supabase/functions/_shared/contentPublication.ts';
const actor='57000000-0000-4000-8000-000000000001';
function harness(options={}) {
  const calls=[];
  const uploads=[];
  const handler=createOwnerControlPlaneHandler({
    env:key=>key==='SUPABASE_URL'?'https://mhumbczqrzutdnraafhs.supabase.co':undefined,
    clients:()=>({user:{auth:{getUser:async()=>({data:{user:{id:actor,email_confirmed_at:'2026-10-01'}},error:null})}},
      server:{storage:options.storage===false?undefined:{from:()=>({upload:async(path,body)=>{uploads.push({path,body});return {data:{},error:options.uploadError?{message:'x'}:null};}})},
        rpc:async(name,args)=>{calls.push({name,args});const out=typeof options.rpc==='function'?options.rpc(name,args):options.rpc;return out??{data:name==='mcy_content_snapshot'?{display:{discover_order:[],policies:{show_teacher_names:true,ai_image_label:true},editors_choice:[]},display_version:1,items:[]}:{item_id:'video-a',enabled:true,unchanged:false},error:null};}}}),
    readModels:async()=>{throw new Error('must not call a provider');},readJson:(r)=>r.json(),isBodyTooLarge:()=>false,isBodyTimeout:()=>false
  });
  return {calls,uploads,run:async(body)=>{const r=await handler(new Request('https://edge.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer fictional-only'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};}};
}
const on={action:'set_chut_pool',itemId:'video-a',seq:2,enabled:true};

test('set_chut_pool validates strictly, sends the token actor and the version number only, and rebuilds the snapshot',async()=>{
  for(const body of [{...on,itemId:'Bad Id'},{...on,itemId:undefined},{...on,seq:0},{...on,seq:1.5},{...on,seq:'2'},{...on,seq:undefined},{...on,enabled:'true'},{...on,enabled:undefined},{...on,actorId:'someone'},{...on,contentVersion:'a'.repeat(64)},{...on,meta:{}}]){
    const h=harness();const r=await h.run(body);assert.ok(r.status===400,JSON.stringify(body));assert.equal(h.calls.length,0);
  }
  const h=harness();const r=await h.run(on);
  assert.equal(r.status,200);
  assert.deepEqual(h.calls.map(c=>c.name),['mcy_chut_pool_set','mcy_content_snapshot','mcy_content_snapshot']); // K1: the second read verifies what was written
  assert.deepEqual(h.calls[0].args,{p_actor_id:actor,p_item_id:'video-a',p_seq:2,p_enabled:true});
  assert.equal(r.body.snapshotSynced,true);assert.equal(h.uploads.length,1);assert.equal(h.uploads[0].path,'manifest.json');
  assert.deepEqual(Object.keys(r.body).sort(),['receipt','snapshotSynced']);
});
test('set_chut_pool_global validates, sends the token actor and rebuilds the snapshot; a failed rewrite is reported, not hidden',async()=>{
  for(const body of [{action:'set_chut_pool_global'},{action:'set_chut_pool_global',enabled:1},{action:'set_chut_pool_global',enabled:null},{action:'set_chut_pool_global',enabled:true,itemId:'video-a'}]){
    const h=harness();assert.equal((await h.run(body)).status,400);assert.equal(h.calls.length,0);
  }
  const h=harness({rpc:(name)=>name==='mcy_chut_pool_global_set'?{data:{enabled:false,unchanged:false},error:null}:undefined});
  const r=await h.run({action:'set_chut_pool_global',enabled:false});
  assert.deepEqual(h.calls[0],{name:'mcy_chut_pool_global_set',args:{p_actor_id:actor,p_enabled:false}});
  assert.deepEqual([r.status,r.body.receipt.enabled,r.body.snapshotSynced],[200,false,true]);
  const failed=await harness({uploadError:true,rpc:(name)=>name==='mcy_chut_pool_global_set'?{data:{enabled:true,unchanged:false},error:null}:undefined}).run({action:'set_chut_pool_global',enabled:true});
  assert.deepEqual([failed.status,failed.body.snapshotSynced],[200,false]);
  const noStorage=await harness({storage:false,rpc:(name)=>name==='mcy_chut_pool_global_set'?{data:{enabled:true,unchanged:false},error:null}:undefined}).run({action:'set_chut_pool_global',enabled:true});
  assert.equal(noStorage.status,200);assert.equal(noStorage.body.snapshotSynced,undefined);
});
test('a refused switch writes no snapshot and maps to a stable code without database detail',async()=>{
  const cases=[[{code:'22023',message:'content_not_approved'},409,'content_not_approved'],[{code:'22023',message:'labels_incomplete'},409,'labels_incomplete'],
    [{code:'22023',message:'invalid_chut_pool_entry'},400,'invalid_chut_pool_entry'],[{code:'22023',message:'content_item_not_found'},404,'content_item_not_found'],
    [{code:'PT429',message:'chut_pool_limit_reached'},429,'content_limit_reached'],[{code:'42501',message:'owner_access_required'},403,'owner_access_required'],
    [{code:'42501',message:'Private detail'},403,'content_access_required'],[{code:'XX000',message:'Private detail'},503,'content_result_uncertain']];
  for(const [error,status,code] of cases){
    const h=harness({rpc:()=>({data:null,error})});const r=await h.run(on);
    assert.deepEqual([r.status,r.body.error],[status,code]);assert.deepEqual(h.calls.map(c=>c.name),['mcy_chut_pool_set']);assert.equal(h.uploads.length,0);assert.ok(!JSON.stringify(r.body).includes('Private detail'));
  }
  const odd=await harness({rpc:()=>({data:'not an object',error:null})}).run(on);assert.equal(odd.status,503);
});
test('read_chut_pool takes nothing from the body, sends the token actor and trusts only a well-formed answer',async()=>{
  assert.equal((await harness().run({action:'read_chut_pool',itemId:'video-a'})).status,400);
  const answer={global:true,rows:[{item_id:'video-a',seq:1,enabled:true,effective:true,areas:['back']}],truncated:false,events:[]};
  const h=harness({rpc:()=>({data:answer,error:null})});const r=await h.run({action:'read_chut_pool'});
  assert.deepEqual([r.status,r.body],[200,answer]);assert.deepEqual(h.calls[0],{name:'mcy_chut_pool_list',args:{p_actor_id:actor}});
  for(const bad of [{...answer,global:'yes'},{...answer,rows:null},{...answer,events:null},{rows:[],events:[],truncated:false},{global:false,rows:[],events:[]}]){
    assert.equal((await harness({rpc:()=>({data:bad,error:null})}).run({action:'read_chut_pool'})).status,503);
  }
});

const full={pace:'slow',floorContact:false,guidance:'more'};
const item=(id,payload,patch={})=>({item_id:id,kind:'video_lesson',seq:1,content_hash:'a'.repeat(64),title:'Fictional '+id,payload:{youtubeId:'AAAAAAAAAAA',summary:'Fictional summary',durationLabel:'0:43',orientation:'portrait',areas:['back'],...payload},author_kind:'mcy',origin:'authored',author_label:null,...patch});
const group=ids=>({item_id:'group-x',kind:'course_group',seq:1,content_hash:'b'.repeat(64),title:'Fictional group',payload:{summary:'Fictional group summary',lessonIds:ids},author_kind:'mcy',origin:'authored',author_label:null});
const manifest=items=>buildManifest({display:{discover_order:[],policies:{show_teacher_names:true,ai_image_label:true},editors_choice:[]},display_version:1,items:[...items,group(items.map(i=>i.item_id))]},new Date('2026-12-14T00:00:00Z'));
const byId=(m,id)=>m.lessons.find(l=>l.id===id);

test('labels are published for exactly the lessons marked chut_pool, complete and well formed; nothing else',()=>{
  const m=manifest([
    item('video-on',{labels:{...full,intents:['Thả lỏng'],energy:['Thấp'],contexts:['nguoi_moi']}},{chut_pool:true}),
    item('video-off',{labels:full},{chut_pool:false}),
    item('video-unmarked',{labels:full}),
    item('video-incomplete',{labels:{pace:'slow',floorContact:false}},{chut_pool:true}),
    item('video-noareas',{areas:[],labels:full},{chut_pool:true}),
    item('video-badlabel',{labels:{...full,pace:'fast'}},{chut_pool:true}),
    item('video-extrakey',{labels:{...full,notes:'free text'}},{chut_pool:true}),
    item('video-nolabels',{},{chut_pool:true}),
    item('video-truthy',{labels:full},{chut_pool:'true'}),
  ]);
  assert.deepEqual(byId(m,'video-on').labels,{...full,intents:['Thả lỏng'],energy:['Thấp'],contexts:['nguoi_moi']});
  // A payload with malformed labels never passes validPayload (the save path refuses it too), so that lesson is not published at all.
  for(const id of ['video-badlabel','video-extrakey']) assert.equal(byId(m,id),undefined,id);
  for(const id of ['video-off','video-unmarked','video-incomplete','video-noareas','video-nolabels','video-truthy']){
    assert.ok(byId(m,id),id+' is still published as a lesson');assert.equal('labels' in byId(m,id),false,id);
  }
  assert.deepEqual(byId(m,'video-on').areas,['back']);
  assert.ok(!JSON.stringify(m).includes('free text'));
});
test('a snapshot from an older database (no chut_pool key anywhere) publishes no labels and is otherwise unchanged',()=>{
  const withLabels=manifest([item('video-a',{labels:full})]);const plain=manifest([item('video-a',{})]);
  assert.deepEqual(withLabels,{...plain,generated_at:withLabels.generated_at});
  assert.equal('labels' in withLabels.lessons[0],false);
});
