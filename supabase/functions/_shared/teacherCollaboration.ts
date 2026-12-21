import { handleLiveLearner, liveClassesOpen, liveLearnerActions, liveUnavailable } from './liveClasses.ts';
import { handleLiveProposalsTeacher, liveProposalTeacherActions } from './liveProposals.ts';
import { handleNotificationsLearner, notifyLearnerActionNames } from './notifications.ts';
import { handleTeacherDeletionTeacher, teacherDeletionTeacherActions } from './teacherDeletion.ts';
import { projectGateOpen } from './projectGate.ts';
import { requireStaffAal2, type StaffMfaFactor } from './staffMfaGuard.ts';
import { guardMediaAgreement, MEDIA_AGREEMENT_REQUIRED_BODY } from './teacherMediaAgreement.ts';
type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };
export type CollaborationClients = {
 user: { auth: { getUser(token: string): Promise<{ data: { user: { id: string; email_confirmed_at?: string | null; factors?: StaffMfaFactor[] | null } | null }; error: unknown }> } };
 server: { rpc(name: string, args: Record<string, unknown>): PromiseLike<RpcResult> };
};
export type CollaborationDependencies = {
 env(name: string): string | undefined;
 clients(authorization: string): CollaborationClients;
 readJson(request: Request, maxBytes: number): Promise<unknown>;
 isBodyTooLarge(error: unknown): boolean;
 isBodyTimeout(error: unknown): boolean;
};
const actions = new Set(['workspace','save_profile','invite_request','admit_member','admin_report','revoke_member','decide_invite_request',
 'read_document','save_document','submit_document','withdraw_document','assign_reviewer','review_document',
 'approved_catalog','admin_enrollment','admin_completion','read_feedback','save_feedback','send_feedback',
 'live_my_entitlements','live_meeting_link',...liveProposalTeacherActions,...teacherDeletionTeacherActions]);
// LC0: these go to the F0 RPCs (liveClasses.ts) behind MCY_LIVE_CLASSES_ENABLED; the rest stays on the candidate dispatch.
const live = new Set(liveLearnerActions);
// LC2: a teacher's class proposals (liveProposals.ts), behind MCY_LIVE_TEACHER_PROPOSALS_ENABLED and the LC0 switch.
const proposals = new Set(liveProposalTeacherActions);
// LC3 (draft migration 20261210163215, not applied): a teacher's account deletion request, content hide and intake stop, behind
// MCY_LIVE_TEACHER_DELETION_ENABLED and the LC0 switch.
const deletion = new Set(teacherDeletionTeacherActions);
// LC1a (migration 20261210105531, applied on staging): the caller's own notifications and preferences, behind the same LC0 gate.
const notify = new Set(notifyLearnerActionNames); for (const name of notify) actions.add(name);
// B10 staff MFA: the caller's own learner actions (their live-class entitlements, their learner notification feed and preferences) are
// learner-app calls, which never ask for a second step, so they skip the staff aal2 gate. Every other action, admin_enrollment included,
// is gated. B11: `live_meeting_link` is gated (it also hands a teacher the links of the classes they teach), and a notification action
// that asks for any scope other than the learner feed (scope "staff", or anything malformed) is gated. The gate itself lets a caller
// with no staff role through, so learners are not asked.
export const staffMfaLearnerExempt: ReadonlySet<string> = new Set(['live_my_entitlements',...notifyLearnerActionNames]);
/** Whether this request skips the staff aal2 gate: a learner-own action, and for the feed actions only the learner scope. */
export function staffMfaExempt(action: string, payload: Record<string, unknown>): boolean {
 if(!staffMfaLearnerExempt.has(action))return false;
 return !Object.prototype.hasOwnProperty.call(payload,'scope') || payload.scope===undefined || payload.scope===null || payload.scope==='learner';
}
/** Read-only view of the accepted action names, for the gate test that walks every action. */
export const collaborationActionNames: ReadonlySet<string> = actions;
const headers = { 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin' };
const response = (status: number, body: unknown) => new Response(JSON.stringify(body), {status,headers});
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value==='object' && !Array.isArray(value);

/** Authenticated identity only. SQL rechecks live roles, assignment and state for every operation. */
export function createTeacherCollaborationHandler(deps: CollaborationDependencies) {
 return async (request: Request): Promise<Response> => {
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return response(405,{error:'method_not_allowed'});
  const collaborationOpen=deps.env('MCY_TEACHER_COLLABORATION_ENABLED')==='true' && projectGateOpen(deps.env,'workspace',{exact:true});
  const liveOpen=liveClassesOpen(deps.env);
  if(!collaborationOpen && !liveOpen)return response(404,{error:'collaboration_unavailable'});
  const authorization=request.headers.get('authorization')??'';
  if(!/^Bearer \S+$/i.test(authorization))return response(401,{error:'authentication_required'});
  try {
   const clients=deps.clients(authorization);
   const verified=await clients.user.auth.getUser(authorization.slice(7));
   const actor=verified.data.user;
   if(verified.error || !actor || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actor.id) || !actor.email_confirmed_at)
    return response(401,{error:'authentication_required'});
   const body=await deps.readJson(request,55000);
   if(!record(body) || Object.keys(body).some(key=>!['action','payload'].includes(key)) || typeof body.action!=='string' || !actions.has(body.action) || !record(body.payload)
    || Object.keys(body.payload).some(key=>['actor_id','user_id','role','expert_verified','publish','publication_enabled'].includes(key)))
    return response(400,{error:'invalid_collaboration_request'});
   // B10 staff MFA: the single aal2 choke point before any dispatch (staffMfaGuard.ts).
   if(!staffMfaExempt(body.action,body.payload)){
    const gate=await requireStaffAal2({token:authorization.slice(7),identity:{id:actor.id,factors:actor.factors??null},env:deps.env,server:clients.server});
    if(gate)return response(gate.status,gate.body);
   }
   // Media agreement write guard (teacherMediaAgreement.ts, Owner 21/12): a guarded write (e.g. live_proposal_save) first asks
   // mcy_teacher_agreement_require on its first database call; switch OFF answers 'off' and the action runs unchanged.
   const guarded=guardMediaAgreement(clients.server,body.action,body.payload,actor.id,deps.env);
   const db=guarded.server;
   const stopped=()=>{
    const outcome=guarded.outcome();
    if(outcome==='required')return response(409,{...MEDIA_AGREEMENT_REQUIRED_BODY});
    if(outcome==='unavailable')return response(503,{error:'collaboration_unavailable'});
    return null;
   };
   if(deletion.has(body.action)){
    const answer=await handleTeacherDeletionTeacher(body.action,body.payload,actor.id,db,deps.env);
    return stopped()??(answer.status===200?response(200,{result:answer.body}):response(answer.status,answer.body));
   }
   if(proposals.has(body.action)){
    const answer=await handleLiveProposalsTeacher(body.action,body.payload,actor.id,db,deps.env);
    return stopped()??(answer.status===200?response(200,{result:answer.body}):response(answer.status,answer.body));
   }
   if(live.has(body.action)){
    if(!liveOpen)return response(liveUnavailable.status,liveUnavailable.body);
    const answer=await handleLiveLearner(body.action,body.payload,actor.id,db);
    return stopped()??(answer.status===200?response(200,{result:answer.body}):response(answer.status,answer.body));
   }
   if(notify.has(body.action)){
    const answer=await handleNotificationsLearner(body.action,body.payload,actor.id,db,deps.env);
    return stopped()??(answer.status===200?response(200,{result:answer.body}):response(answer.status,answer.body));
   }
   if(!collaborationOpen)return response(404,{error:'collaboration_unavailable'});
   const result=await db.rpc('mcy_collaboration_dispatch',{p_actor_id:actor.id,p_action:body.action,p_payload:body.payload});
   const halted=stopped();
   if(halted)return halted;
   if(result.error){
    const code=result.error.code;
    if(code==='42501')return response(403,{error:'collaboration_access_denied'});
    // Domain conflicts are non-retryable; genuine SQLSTATE 40001 remains an infrastructure failure.
    if(code==='PT409' || code==='23505')return response(409,{error:'collaboration_conflict'});
    if(code==='22023' || code==='22P02' || code==='23514' || code==='23502')return response(400,{error:'invalid_collaboration_request'});
    if(code==='54000')return response(429,{error:'collaboration_limit'});
    return response(503,{error:'collaboration_unavailable'});
   }
   return response(200,{result:result.data});
  }catch(error){
   if(deps.isBodyTooLarge(error))return response(413,{error:'request_body_too_large'});
   if(deps.isBodyTimeout(error))return response(408,{error:'request_body_timeout'});
   if(error instanceof SyntaxError)return response(400,{error:'invalid_collaboration_request'});
   return response(503,{error:'collaboration_unavailable'});
  }
 };
}
