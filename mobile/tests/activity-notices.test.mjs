import test from 'node:test';
import assert from 'node:assert/strict';
import { activityDestination, groupUnreadActivity, incomingFriendRequestCount, showsInNotifications } from '../src/lib/activity-notices.ts';

test('read notices are hidden and unread replies for one destination form a single card', () => {
  const groups = groupUnreadActivity([
    { id: 'old', kind: 'discussion_reply', target: 'one', is_read: true },
    { id: 'new-1', kind: 'discussion_reply', target: 'one', is_read: false },
    { id: 'new-2', kind: 'discussion_reply', target: 'one', is_read: false },
    { id: 'other', kind: 'discussion_reply', target: 'two', is_read: false },
    { id: 'thanks', kind: 'confession_thanks', target: 'one', is_read: false },
  ]);
  assert.equal(groups.length, 3);
  assert.deepEqual(groups[0].ids, ['new-1', 'new-2']);
  assert.deepEqual(groups[1].ids, ['other']);
  assert.deepEqual(groups[2].ids, ['thanks']);
});

test('discussion alerts focus the thread in My discussions and confession alerts open the private item', () => {
  assert.deepEqual(activityDestination({ kind: 'discussion_reply', target: 'topic-1' }),
    { pathname: '/discussions', params: { focusTopic: 'topic-1' } });
  for (const kind of ['confession_reply', 'confession_thanks']) {
    assert.deepEqual(activityDestination({ kind, target: 'item-1' }),
      { pathname: '/confession', params: { view: 'detail', item: 'item-1' } });
  }
});

test('reading invitations and shared note comments open Pro collaboration, not confession or friends',()=>{
 assert.deepEqual(activityDestination({kind:'study_invitation',target:'invite-1'}),{pathname:'/pro',params:{together:'invite-1'}});
 assert.deepEqual(activityDestination({kind:'study_comment',target:'invite-1'}),{pathname:'/pro',params:{sharedNotes:'invite-1'}});
});

test('friend notices open Friends and name the person in every language', async () => {
  const { friendNoticeText, isFriendNotice } = await import('../src/lib/activity-notices.ts');
  for (const kind of ['friend_request', 'friend_accepted']) {
    assert.ok(isFriendNotice(kind));
    assert.deepEqual(activityDestination({ kind, target: 'link-1' }), { pathname: '/friends', params: { view: 'friends', ...(kind === 'friend_request' ? { requests: '1' } : {}) } });
    for (const language of ['en', 'pt', 'es', 'ru']) {
      assert.match(friendNoticeText(language, { kind, name: 'Jess' }), /Jess/);
      assert.doesNotMatch(friendNoticeText(language, { kind }), /\{name\}/);
    }
  }
  assert.equal(friendNoticeText('en', { kind: 'friend_request', name: 'Jess' }), 'Jess sent you a friend request');
  assert.equal(friendNoticeText('en', { kind: 'friend_accepted', name: 'Tanya' }), 'You and Tanya are now friends');
});

test('the newest activity snapshot is used, falling back on older servers', async () => {
  const { activitySnapshot } = await import('../src/lib/activity-notices.ts');
  const asked = [];
  const old = { rpc: async (name) => { asked.push(name); return name === 'activity_snapshot_v2' ? { data: { unread: 2 }, error: null } : { data: null, error: { code: 'PGRST202' } }; } };
  assert.deepEqual((await activitySnapshot(old)).data, { unread: 2 });
  assert.deepEqual(asked, ['activity_snapshot_v5', 'activity_snapshot_v4', 'activity_snapshot_v3', 'activity_snapshot_v2']);
});

test('reading notices distinguish invitations, acceptances and comments in all languages', async()=> {
 const {studyNoticeText}=await import('../src/lib/activity-notices.ts');
 for(const language of ['en','pt','es','ru']) {
  const invited=studyNoticeText(language,{kind:'study_invitation',name:'Taya',event:'invited'},'Ruth');
  const accepted=studyNoticeText(language,{kind:'study_invitation',name:'Taya',event:'accepted'},'Ruth');
  const comment=studyNoticeText(language,{kind:'study_comment',name:'Taya'},'Ruth');
  for(const text of [invited,accepted,comment]) { assert.match(text,/Taya/); assert.match(text,/Ruth/); assert.doesNotMatch(text,/undefined|\{name\}|\{plan\}/); }
  assert.notEqual(invited,accepted); assert.notEqual(comment,accepted);
 }
 const common={kind:'study_invitation',target:'room',is_read:false};
 assert.equal(groupUnreadActivity([{...common,id:'invite',event:'invited'},{...common,id:'accepted',event:'accepted'}]).length,2);
 assert.equal(studyNoticeText('en',{kind:'study_comment'}),'Someone commented on a shared note in your reading plan');
});
test('shared-note notices have distinct copy and grouping in every language', async()=>{
 const {studyNoticeText}=await import('../src/lib/activity-notices.ts');
 for(const language of ['en','pt','es','ru']) {
  const shared=studyNoticeText(language,{kind:'study_comment',name:'Taya',event:'shared'},'Ruth');
  assert.match(shared,/Taya/); assert.match(shared,/Ruth/);
  assert.notEqual(shared,studyNoticeText(language,{kind:'study_comment',name:'Taya',event:'comment'},'Ruth'));
 }
 const common={kind:'study_comment',target:'group',is_read:false};
 const groups=groupUnreadActivity([{...common,id:'one',event:'shared',created_at:'2026-12-01T10:00:00Z'},{...common,id:'two',event:'shared',created_at:'2026-12-01T11:00:00Z'},{...common,id:'comment',event:'comment'}]);
 assert.equal(groups.length,2); assert.equal(groups[0].item.id,'two'); assert.deepEqual(groups[0].ids,['one','two']);
 assert.deepEqual(activityDestination(groups[0].item),{pathname:'/pro',params:{sharedNotes:'group'}});
});

test("pending friend requests contribute only to Your people and duplicate notices count once", () => {
  const base = { is_read: false };
  const items = [
    { ...base, kind: "friend_request", target: "request-a", id: "one" },
    { ...base, kind: "friend_request", target: "request-a", id: "two" },
    { ...base, kind: "friend_request", target: "request-b", id: "three" },
    { ...base, kind: "friend_accepted", target: "friendship", id: "accepted" },
    { ...base, kind: "discussion_reply", target: "topic", id: "reply" },
  ];
  assert.equal(incomingFriendRequestCount(items), 2);
  assert.deepEqual(items.filter((item) => showsInNotifications(item.kind)).map((item) => item.id), ["accepted", "reply"]);
});

test("only a thank-you notification carries the marker that plays the private heart", () => {
  assert.deepEqual(activityDestination({ id: "thank-notice", kind: "confession_thanks", target: "comfort" }), {
    pathname: "/confession", params: { view: "detail", item: "comfort", privateThanks: "thank-notice" },
  });
  assert.deepEqual(activityDestination({ id: "reply-notice", kind: "confession_reply", target: "burden" }), {
    pathname: "/confession", params: { view: "detail", item: "burden" },
  });
});
