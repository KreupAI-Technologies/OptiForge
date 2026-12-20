import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnGatewayInit,
    MessageBody,
    ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { OnEvent } from '@nestjs/event-emitter';
import { Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { UserSessionService } from '../../it-admin/services/user-session.service';
import { getCorsConfig } from '../../../common/security/security.config';
import {
    SocketIdentity,
    authenticateSocket,
    companyRoom,
    projectRoom,
    userRoom,
} from '../../../common/realtime/socket-auth';

/**
 * Live workflow feed. A socket must carry the same access token as the API;
 * it then hears only its own company's events, and project feeds are rooms
 * inside that company.
 */
@WebSocketGateway({
    cors: getCorsConfig(process.env.FRONTEND_URL || 'http://localhost:3000'),
    namespace: 'workflow',
})
export class WorkflowGateway implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, OnModuleDestroy {
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(WorkflowGateway.name);
    private sweep?: NodeJS.Timeout;

    constructor(@Optional() private readonly moduleRef?: ModuleRef) {}

    private sessions(): UserSessionService | null {
        try {
            return this.moduleRef?.get(UserSessionService, { strict: false }) ?? null;
        } catch {
            return null;
        }
    }

    /** Whether the socket's sign-in session is still open (sockets without a session id are the demo identity). */
    private async sessionOpen(identity: SocketIdentity): Promise<boolean> {
        const sessions = this.sessions();
        if (!sessions || !identity.sid) return true;
        return sessions.isActive(identity.sid, identity.userId).catch(() => false);
    }

    /** Signed-out sockets are dropped within a minute, not left listening until the token expires. */
    afterInit() {
        const every = Number(process.env.SOCKET_SESSION_SWEEP_MS) || 60_000;
        this.sweep = setInterval(() => void this.dropEndedSessions(), every);
        this.sweep.unref?.();
    }

    onModuleDestroy() {
        if (this.sweep) clearInterval(this.sweep);
    }

    async dropEndedSessions(): Promise<void> {
        const sockets: Map<string, Socket> | undefined = (this.server as any)?.sockets;
        if (!sockets?.size) return;
        for (const client of sockets.values()) {
            const identity = client.data?.identity as SocketIdentity | undefined;
            if (identity && !(await this.sessionOpen(identity))) client.disconnect(true);
        }
    }

    async handleConnection(client: Socket) {
        const identity = authenticateSocket(client.handshake);
        if (!identity || !identity.companyId || !(await this.sessionOpen(identity))) {
            // No token, a bad one, an ended session, or a system admin with no
            // company picked: there is no company feed to give it.
            client.disconnect(true);
            return;
        }
        client.data.identity = identity;
        client.join(companyRoom(identity.companyId));
        client.join(userRoom(identity.userId));
        this.logger.log(`Client ${client.id} connected for user ${identity.userId}`);
    }

    handleDisconnect(client: Socket) {
        this.logger.log(`Client disconnected: ${client.id}`);
    }

    @SubscribeMessage('joinProject')
    handleJoinProject(
        @MessageBody() projectId: string,
        @ConnectedSocket() client: Socket,
    ) {
        const identity = client.data.identity as SocketIdentity | undefined;
        if (!identity?.companyId || typeof projectId !== 'string' || !projectId) {
            return { event: 'error', data: 'Not allowed' };
        }
        client.join(projectRoom(identity.companyId, projectId));
        return { event: 'joinedProject', data: projectId };
    }

    @SubscribeMessage('leaveProject')
    handleLeaveProject(
        @MessageBody() projectId: string,
        @ConnectedSocket() client: Socket,
    ) {
        const identity = client.data.identity as SocketIdentity | undefined;
        if (identity?.companyId && typeof projectId === 'string') {
            client.leave(projectRoom(identity.companyId, projectId));
        }
        return { event: 'leftProject', data: projectId };
    }

    @OnEvent('workflow.event')
    handleWorkflowEvent(event: { type: string; payload: any; companyId?: string | null }) {
        const companyId = event?.companyId;
        // An event with no company can't be routed safely, so nobody gets it.
        if (!companyId) return;

        const projectId = event.payload?.projectId;
        if (projectId) {
            this.server.to(projectRoom(companyId, projectId)).emit('workflowEvent', event);
        }
        // Company-wide listeners (dashboards).
        this.server.to(companyRoom(companyId)).emit('globalWorkflowEvent', event);
    }

    @OnEvent('workflow.phase.changed')
    handlePhaseChange(payload: any) {
        const companyId = payload?.companyId;
        if (!companyId || !payload?.projectId) return;
        this.server.to(projectRoom(companyId, payload.projectId)).emit('phaseChanged', payload);
    }
}
