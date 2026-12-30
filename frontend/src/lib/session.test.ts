import { sessionFetch } from './session';

const reply = (status: number) => ({ status, ok: status < 400 }) as Response;

/** Answers calls to the API from `api` in turn, and renewals with `refresh`. */
function server(api: number[], refresh: number) {
  const mock = jest.fn(async (url: string) => reply(url.endsWith('/auth/refresh') ? refresh : api.shift()!));
  global.fetch = mock as unknown as typeof fetch;
  const count = (part: string) => mock.mock.calls.filter(([url]) => url.includes(part)).length;
  return { count };
}

describe('sessionFetch', () => {
  // Already on the sign-in page: jsdom cannot follow a real redirect.
  beforeEach(() => {
    window.history.pushState({}, '', '/login');
    localStorage.setItem('user', '{}');
  });

  it('renews an expired sign-in and repeats the call', async () => {
    const { count } = server([401, 201], 200);
    expect((await sessionFetch('/x', { method: 'POST', body: '{}' })).status).toBe(201);
    expect(count('/x')).toBe(2);
    expect(localStorage.getItem('user')).not.toBeNull();
  });

  it('renews once for calls made together', async () => {
    const { count } = server([401, 401, 200, 200], 200);
    await Promise.all([sessionFetch('/x'), sessionFetch('/x')]);
    expect(count('/auth/refresh')).toBe(1);
  });

  it('forgets the user when the session is over, but not when the server is down', async () => {
    server([401], 503);
    expect((await sessionFetch('/x')).status).toBe(401);
    expect(localStorage.getItem('user')).not.toBeNull();
    server([401], 401);
    await sessionFetch('/x');
    expect(localStorage.getItem('user')).toBeNull();
  });
});
