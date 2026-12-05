import { AccessToken, RoomServiceClient, TrackSource } from 'npm:livekit-server-sdk@2.19.2';
import { serve,identity,json,env } from '../_shared/http.ts';
const configured=()=>['LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET'].every(k=>!!Deno.env.get(k));
// Before the speak_mode column exists every participant may speak, as before.
const speakMode=(g:{speak_mode?:string})=>g.speak_mode==='invited'?'invited':'everyone';
const mayPublish=(mode:string,m:{can_speak?:boolean|null,speech_revoked?:boolean|null,guest_speaker?:boolean|null})=>m.speech_revoked?false:m.guest_speaker===true||(mode==='everyone'||m.can_speak===true);
const publishing=(canPublish:boolean)=>({permission:{canSubscribe:true,canPublish,canPublishSources:[TrackSource.MICROPHONE],canPublishData:false}});
serve(async(req)=>{
 if(req.method==='GET')return json({configured:configured(),audioOnly:true,missing:['LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET'].filter(k=>!Deno.env.get(k))});
 const {user,client,service}=await identity(req);const body=await req.json();
 if(!configured())return json({error:'audio_not_configured'},503);
 const server=new RoomServiceClient(env('LIVEKIT_URL').replace('wss:','https:'),env('LIVEKIT_API_KEY'),env('LIVEKIT_API_SECRET'));
 if(body.action==='catalog'){
  const allowed=await client.rpc('gathering_command',{p_action:'list'});if(allowed.error)throw allowed.error;
  const ids=(allowed.data??[]).map((g:{id:string})=>g.id);if(!ids.length)return json({rooms:[]});
  const records=await service.from('gatherings').select('id,room_name').in('id',ids);if(records.error)throw records.error;
  const rooms=await server.listRooms((records.data??[]).map(g=>g.room_name));return json({rooms:rooms.map(r=>({id:records.data?.find(g=>g.room_name===r.name)?.id,participants:r.numParticipants}))});
 }
 const record=await service.from('gatherings').select('*').eq('id',body.gatheringId).maybeSingle();if(record.error)throw record.error;const g=record.data;
 if(!g)return json({error:'unavailable'},404);const host=g.host_id===user.id;
 const participation=await client.rpc('participation_allowed');if(participation.error||!participation.data)return json({error:'not_allowed'},403);
 if(body.action==='close'){
  if(!host)return json({error:'host_required'},403);
  const updated=await service.from('gatherings').update({status:'ended'}).eq('id',g.id);if(updated.error)throw updated.error;
  // Closing is retryable. Persist closure first so no new access tokens can be issued.
  try{await server.deleteRoom(g.room_name);}catch(e){if((e as {code?:string}).code!=='not_found')return json({error:'close_retry'},503);}
  return json({closed:true});
 }
 if(g.status!=='published'||Date.now()>=Date.parse(g.ends_at))return json({error:'ended'},409);
 if(body.action==='attendance'){
  if(Date.now()<Date.parse(g.starts_at))return json({error:'not_started'},409);
  try{
   const participant=await server.getParticipant(g.room_name,user.id);
   if(participant.identity!==user.id)return json({error:'not_connected'},409);
  }catch(e){if((e as {code?:string}).code==='not_found')return json({error:'not_connected'},409);throw e;}
  const saved=await service.rpc('record_gathering_attendance',{p_user:user.id,p_gathering:g.id});
  if(saved.error)throw saved.error;
  return json({recorded:true});
 }
 if(body.action==='state'){
  const membership=await client.from('memberships').select('user_id,hand_raised,can_speak').eq('gathering_id',g.id);
  if(membership.error)throw membership.error;
  if(!host&&!membership.data.some(m=>m.user_id===user.id))return json({error:'not_allowed'},403);
  // Each person also learns whether their own hand is still up, so a hand the
  // host cleared (by allowing them, or by Mute everyone) goes down on their screen.
  // Everyone in the room sees who the guest speakers are.
  const guests=await service.from('memberships').select('user_id').eq('gathering_id',g.id).eq('guest_speaker',true);if(guests.error)throw guests.error;
  return json({hands:host?membership.data.filter(m=>m.hand_raised).map(m=>m.user_id):[],raised:membership.data.some(m=>m.user_id===user.id&&m.hand_raised),guests:(guests.data??[]).map(m=>m.user_id),endsAt:g.ends_at,speakMode:speakMode(g)});
 }
 if(body.action==='speak_mode'){
  if(!host)return json({error:'host_required'},403);
  const mode=body.enabled===true?'everyone':'invited';
  // A weekly series keeps one rule: this gathering and the later ones in it.
  const scope=service.from('gatherings').update({speak_mode:mode}).eq('host_id',user.id);
  const saved=g.series_id?await scope.eq('series_id',g.series_id).gte('starts_at',g.starts_at):await scope.eq('id',g.id);if(saved.error)throw saved.error;
  const members=await service.from('memberships').select('user_id,can_speak,speech_revoked,guest_speaker').eq('gathering_id',g.id);if(members.error)throw members.error;
  for(const m of members.data??[]){
   if(m.user_id===g.host_id)continue;
   try{await server.updateParticipant(g.room_name,m.user_id,publishing(mayPublish(mode,m)));}
   catch{/* Not in the room right now: their next join follows the new rule. */}
  }
  return json({speakMode:mode});
 }
 if(body.action==='mute_all'){
  if(!host)return json({error:'host_required'},403);
  // One meaning in every gathering: everyone but the host and guest speakers
  // goes back to listening, and only people the host allows may speak, until
  // the host opens the floor again. Guests are muted too but stay guests, so
  // they may switch back on. Raised hands start over.
  const mode=await service.from('gatherings').update({speak_mode:'invited'}).eq('id',g.id);if(mode.error)throw mode.error;
  const r=await service.from('memberships').update({can_speak:false,hand_raised:false}).eq('gathering_id',g.id).neq('user_id',g.host_id);if(r.error)throw r.error;
  const guestRows=await service.from('memberships').select('user_id').eq('gathering_id',g.id).eq('guest_speaker',true).eq('speech_revoked',false);if(guestRows.error)throw guestRows.error;
  const guests=new Set((guestRows.data??[]).map(m=>m.user_id));
  let muted=0;
  try{
   for(const p of await server.listParticipants(g.room_name)){
    if(p.identity===g.host_id)continue;
    if(guests.has(p.identity)){
     for(const t of p.tracks){
      if(t.source!==TrackSource.MICROPHONE||t.muted)continue;
      await server.mutePublishedTrack(g.room_name,p.identity,t.sid,true);muted++;
     }
     continue;
    }
    // Taking away the right to publish also stops a microphone that is on.
    await server.updateParticipant(g.room_name,p.identity,publishing(false));muted++;
   }
  }catch(e){if((e as {code?:string}).code!=='not_found')throw e;}
  return json({muted,listeners:true,speakMode:'invited'});
 }
 const speakerScope = {
  host_id: g.host_id,
  scope_kind: g.series_id ? 'series' : 'gathering',
  scope_id: g.series_id ?? g.id,
 };
 if(body.action==='speaker_link'){
  if(!host)return json({error:'host_required'},403);
  const links = service.from('gathering_speaker_links');
  const created = await links.upsert(speakerScope, {
   onConflict: 'host_id,scope_kind,scope_id', ignoreDuplicates: true,
  });
  if (created.error) throw created.error;
  const link = await links.select('token').match(speakerScope).single();
  if (link.error) throw link.error;
  return json({speakerToken:link.data.token});
 }
 if(body.action==='guest'){
  if(!host||typeof body.participant!=='string'||body.participant===user.id)return json({error:'host_required'},403);
  const enabled=body.enabled===true;
  const row=await service.from('memberships').update(enabled?{guest_speaker:true,speech_revoked:false,hand_raised:false}:{guest_speaker:false}).eq('gathering_id',g.id).eq('user_id',body.participant).select('can_speak,speech_revoked,guest_speaker').maybeSingle();
  if(row.error)throw row.error;if(!row.data)return json({error:'participant_missing'},404);
  try{await server.updateParticipant(g.room_name,body.participant,publishing(mayPublish(speakMode(g),row.data)));}
  catch{/* Not in the room right now: their next join follows the new rule. */}
  return json({updated:true});
 }
 if(['speaker','remove'].includes(body.action)){
  if(!host||typeof body.participant!=='string'||body.participant===user.id)return json({error:'host_required'},403);
  const member=await service.from('memberships').select('user_id').eq('gathering_id',g.id).eq('user_id',body.participant).maybeSingle();if(member.error)throw member.error;if(!member.data)return json({error:'participant_missing'},404);
  if(body.action==='remove'){
   const ban=await service.rpc('ban_from_gathering',{p_gathering:g.id,p_user:body.participant});if(ban.error)throw ban.error;
   await server.removeParticipant(g.room_name,body.participant,{revokeTokenTs:BigInt(Math.floor(Date.now()/1000)+1)});
   const r=await service.from('memberships').delete().eq('gathering_id',g.id).eq('user_id',body.participant);if(r.error)throw r.error;
  }else{
   const enabled=body.enabled===true;
   await server.updateParticipant(g.room_name,body.participant,{permission:{canSubscribe:true,canPublish:enabled,canPublishSources:[TrackSource.MICROPHONE],canPublishData:false}});
   // Making someone a listener also ends their guest status.
   const r=await service.from('memberships').update(enabled?{can_speak:true,speech_revoked:false,hand_raised:false}:{can_speak:false,speech_revoked:true,hand_raised:false,guest_speaker:false}).eq('gathering_id',g.id).eq('user_id',body.participant);if(r.error)throw r.error;
  }
  return json({updated:true});
 }
 if(body.action!=='join')return json({error:'invalid_action'},400);
 if(Date.now()<Date.parse(g.starts_at))return json({error:'not_started'},409);
 const reserved=await client.rpc('gathering_command',{p_action:'reserve',p_data:{id:g.id,invite:body.invite??''}});
 if(reserved.error)return json({error:['full','invite_required','not_allowed','unavailable'].find(x=>reserved.error!.message===x)??'join_failed'},409);
 if (!host && typeof body.speaker === 'string' && body.speaker) {
  const link = await service.from('gathering_speaker_links').select('token').match(speakerScope).maybeSingle();
  if (link.error) throw link.error;
  if (link.data?.token === body.speaker) {
  const made=await service.from('memberships').update({guest_speaker:true,hand_raised:false}).eq('gathering_id',g.id).eq('user_id',user.id).eq('speech_revoked',false);if(made.error)throw made.error;
  }
 }
 const membership=await service.from('memberships').select('can_speak,speech_revoked,guest_speaker').eq('gathering_id',g.id).eq('user_id',user.id).single();if(membership.error)throw membership.error;
 await server.createRoom({name:g.room_name,maxParticipants:g.capacity,emptyTimeout:120,departureTimeout:30});
 const profile=await service.from('profiles').select('name').eq('id',user.id).maybeSingle();const name=host?g.host_name:profile.data?.name?.trim()||'Community member';
 // The gathering's rule decides who may unmute: everyone, or only people the
 // host allowed. The host can still remove people or change who speaks.
 const canSpeak=host||mayPublish(speakMode(g),membership.data);
 const token=new AccessToken(env('LIVEKIT_API_KEY'),env('LIVEKIT_API_SECRET'),{identity:user.id,name:name.slice(0,60),ttl:Math.min(300,Math.max(1,Math.floor((Date.parse(g.ends_at)-Date.now())/1000))),metadata:JSON.stringify({role:host?'host':membership.data.guest_speaker&&!membership.data.speech_revoked?'guest':canSpeak?'speaker':'listener'})});
 token.addGrant({roomJoin:true,room:g.room_name,canSubscribe:true,canPublish:canSpeak,canPublishSources:[TrackSource.MICROPHONE],canPublishData:false});
 return json({token:await token.toJwt(),url:env('LIVEKIT_URL'),endsAt:g.ends_at,host,hostId:g.host_id,canSpeak,title:g.title,speakMode:speakMode(g)});
});
