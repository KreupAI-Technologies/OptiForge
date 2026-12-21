import { currentActorName } from './current-actor';

describe('currentActorName', () => {
  afterEach(() => window.localStorage.clear());

  it('uses the cached profile name', () => {
    window.localStorage.setItem('user', JSON.stringify({ fullName: 'Asha Rao', username: 'asha' }));
    expect(currentActorName()).toBe('Asha Rao');
    window.localStorage.setItem('user', JSON.stringify({ firstName: 'Ravi', lastName: 'K', username: 'ravi' }));
    expect(currentActorName()).toBe('Ravi K');
    window.localStorage.setItem('user', JSON.stringify({ username: 'ops' }));
    expect(currentActorName()).toBe('ops');
  });

  it('is empty when nobody is cached or the cache is broken', () => {
    expect(currentActorName()).toBe('');
    window.localStorage.setItem('user', '{bad');
    expect(currentActorName()).toBe('');
  });
});
