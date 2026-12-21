import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { JwtService } from '@nestjs/jwt';
import { authenticateSocket } from '../../../../src/common/realtime/socket-auth';
import { WorkflowGateway } from '../../../../src/modules/workflow/gateways/workflow.gateway';

const SECRET = 'socket-test-secret';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const sign = (payload: object, secret = SECRET) => new JwtService({ secret }).sign(payload);

describe('authenticateSocket', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('accepts the access token cookie', () => {
    const token = sign({ sub: 'u1', companyId: A, sid: 's1' });
    const id = authenticateSocket({ headers: { cookie: `x=1; access_token=${token}` } }, SECRET);
    expect(id).toEqual({ userId: 'u1', sid: 's1', companyId: A, isSystemAdmin: false });
  });

  it('accepts auth.token and a Bearer header', () => {
    const token = sign({ sub: 'u2', companyId: B, sid: 's2' });
    expect(authenticateSocket({ auth: { token } }, SECRET)?.companyId).toBe(B);
    expect(
      authenticateSocket({ headers: { authorization: `Bearer ${token}` } }, SECRET)?.userId,
    ).toBe('u2');
  });

  it('refuses no token, a forged one, an expired one and refresh/MFA tokens', () => {
    delete process.env.DEMO_MODE;
    expect(authenticateSocket({ headers: {} }, SECRET)).toBeNull();
    expect(
      authenticateSocket({ auth: { token: sign({ sub: 'u', companyId: A }, 'other') } }, SECRET),
    ).toBeNull();
    const expired = new JwtService({ secret: SECRET }).sign(
      { sub: 'u', companyId: A },
      { expiresIn: -10 },
    );
    expect(authenticateSocket({ auth: { token: expired } }, SECRET)).toBeNull();
    expect(
      authenticateSocket(
        { auth: { token: sign({ sub: 'u', companyId: A, type: 'refresh' }) } },
        SECRET,
      ),
    ).toBeNull();
  });
});

describe('WorkflowGateway', () => {
  const makeServer = () => {
    const sent: Array<{ room: string; event: string }> = [];
    const server: any = {
      to: (room: string) => ({ emit: (event: string) => sent.push({ room, event }) }),
      emit: () => {
        throw new Error('broadcast to every socket');
      },
    };
    return { server, sent };
  };

  const makeClient = (handshake: any) => {
    const rooms: string[] = [];
    return {
      handshake,
      data: {} as any,
      rooms,
      disconnected: false,
      join(room: string) {
        rooms.push(room);
      },
      leave() {},
      disconnect() {
        this.disconnected = true;
      },
    };
  };

  beforeEach(() => {
    process.env.JWT_SECRET = SECRET;
  });

  it('drops a socket without a valid token', async () => {
    const gw = new WorkflowGateway();
    const client = makeClient({ headers: {} });
    await gw.handleConnection(client as any);
    expect(client.disconnected).toBe(true);
    expect(client.rooms).toEqual([]);
  });

  it("puts a signed-in socket in its company's room only", async () => {
    const gw = new WorkflowGateway();
    const client = makeClient({ auth: { token: sign({ sub: 'u1', companyId: A, sid: 's1' }) } });
    await gw.handleConnection(client as any);
    expect(client.disconnected).toBe(false);
    expect(client.rooms).toEqual([`company:${A}`, 'user:u1']);

    gw.handleJoinProject('p1', client as any);
    expect(client.rooms).toContain(`company:${A}:project:p1`);
  });

  it('drops a socket whose sign-in session has ended, at connect and on the sweep', async () => {
    const open = new Set(['s1']);
    const sessions = { isActive: jest.fn(async (sid: string) => open.has(sid)) };
    const gw = new WorkflowGateway({ get: () => sessions } as any);
    const ended = makeClient({ auth: { token: sign({ sub: 'u1', companyId: A, sid: 'gone' }) } });
    await gw.handleConnection(ended as any);
    expect(ended.disconnected).toBe(true);

    const live = makeClient({ auth: { token: sign({ sub: 'u1', companyId: A, sid: 's1' }) } });
    await gw.handleConnection(live as any);
    expect(live.disconnected).toBe(false);
    gw.server = { sockets: new Map([['x', live]]) } as any;
    open.delete('s1');
    await gw.dropEndedSessions();
    expect(live.disconnected).toBe(true);
  });

  it('refuses a token that names no session', async () => {
    const gw = new WorkflowGateway();
    const client = makeClient({ auth: { token: sign({ sub: 'u1', companyId: A }) } });
    await gw.handleConnection(client as any);
    expect(client.disconnected).toBe(true);
  });

  it('sends an event only to its company, and drops events with no company', () => {
    const gw = new WorkflowGateway();
    const { server, sent } = makeServer();
    gw.server = server;

    gw.handleWorkflowEvent({ type: 'stock.low', payload: { projectId: 'p1' }, companyId: B });
    expect(sent).toEqual([
      { room: `company:${B}:project:p1`, event: 'workflowEvent' },
      { room: `company:${B}`, event: 'globalWorkflowEvent' },
    ]);

    sent.length = 0;
    gw.handleWorkflowEvent({ type: 'stock.low', payload: {} });
    gw.handlePhaseChange({ projectId: 'p1' });
    expect(sent).toEqual([]);
  });
});

describe('socket gateways ratchet', () => {
  it('every gateway authenticates its sockets', () => {
    const src = path.resolve(__dirname, '../../../../src');
    const walk = (dir: string): string[] =>
      fs
        .readdirSync(dir, { withFileTypes: true })
        .flatMap((e) =>
          e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
        );
    const gateways = walk(src).filter(
      (f) => f.endsWith('.ts') && fs.readFileSync(f, 'utf8').includes('@WebSocketGateway('),
    );
    const unauthenticated = gateways
      .filter((f) => !fs.readFileSync(f, 'utf8').includes('authenticateSocket('))
      .map((f) => path.relative(src, f));
    expect(unauthenticated).toEqual([]);
  });
});
