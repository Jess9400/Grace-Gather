// Server configuration only. The client cannot nominate a sandbox tester.
export function acceptsSandboxMembership(user, allowAll, testUsers = '', additionalTestUsers = '') {
  if (allowAll === 'true') return true;
  if (typeof user !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user)) return false;
  return [testUsers, additionalTestUsers].some(list =>
    list.split(',').some(value => value.trim() === user)
  );
}
