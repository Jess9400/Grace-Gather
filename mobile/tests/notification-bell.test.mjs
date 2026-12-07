import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
test('general notifications and conversation unread counts appear on their own icons', () => {
  const bell = read('components/NotificationBell.tsx');
  assert.match(bell, /usePrayerUnread\(\)/);
  assert.match(bell, /counts.messages \+ counts.people.group \+ counts.friendRequests/);
  assert.match(bell, /badge\(unread\)/);
  assert.match(bell, /badge\(peopleUnread\)/);
  assert.match(bell, /name="people-outline"/);
  assert.match(bell, /count > 99 \? "99\+" : count/);
  assert.match(bell, /router\.push\("\/notifications"\)/);
  assert.doesNotMatch(read('components/MemberAvatar.tsx'), /unread|usePrayerUnread/);
  assert.doesNotMatch(read('components/AccountMenuContent.tsx'), /route="\/notifications"/);
  for (const path of ['components/ChurchStrip.tsx', 'components/ScreenNav.tsx', 'components/quiet-ui.tsx', 'app/(tabs)/index.tsx'])
    assert.match(read(path), /<NotificationBell[\s/>]/, path);
});

test('Your people opens friends or chats regardless of unread public discussion replies', () => {
  const require = createRequire(import.meta.url);
  const ts = require('typescript');
  const { outputText } = ts.transpileModule(read('components/NotificationBell.tsx'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  let counts, destination;
  const module = { exports: {} };
  const mocks = {
    'react/jsx-runtime': require('react/jsx-runtime'),
    '@expo/vector-icons': { Ionicons: 'Icon' },
    'expo-router': { router: { navigate: href => { destination = href; } } },
    'react-native': {
      Pressable: 'Pressable', Text: 'Text', View: 'View',
      StyleSheet: { create: styles => styles },
    },
    '../lib/notification-counts': { useUnreadCounts: () => counts },
    '../lib/prayers': { usePrayerUnread: () => 2 },
    '../lib/friends-copy': { friendCopy: (_language, label) => label },
    '../lib/state': { useApp: () => ({ profile: { language: 'en' } }) },
    '../lib/use-interface-copy': { useInterfaceCopy: () => label => label },
  };
  runInNewContext(outputText, { module, exports: module.exports, require: name => mocks[name] });
  const Bell = module.exports.default;
  const unread = { messages: 0, people: { group: 0, comments: 5 }, friendRequests: 0 };
  const cases = [
    [null, 'friendChats', undefined, 0],
    [unread, 'friendChats', undefined, 0],
    [{ ...unread, friendRequests: 1 }, 'friends', '1', 1],
    [{ ...unread, people: { ...unread.people, group: 3 }, friendRequests: 1 }, 'groups', undefined, 4],
    [{ ...unread, messages: 2, people: { ...unread.people, group: 3 }, friendRequests: 1 }, 'friendChats', undefined, 6],
  ];
  for (const [snapshot, view, requests, badge] of cases) {
    counts = snapshot;
    destination = null;
    const { props } = Bell({ elevated: true, onPeoplePress: open => open() })
      .props.children.find(({ props }) => props.accessibilityLabel === 'Your people');
    assert.equal(props.accessibilityValue.text, String(badge));
    props.onPress();
    assert.equal(destination.pathname, '/friends');
    assert.equal(destination.params.view, view);
    assert.equal(destination.params.requests, requests);
  }
});
test('opening the inbox still protects an unsaved page draft', () => {
  assert.match(read('components/ScreenNav.tsx'), /<NotificationBell onPeoplePress=\{leave\} onPress=\{\(\) => leave\(\(\) => router\.navigate\("\/notifications"\)\)\}/);
});
