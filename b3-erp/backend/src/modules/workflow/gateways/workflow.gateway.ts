import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    OnGatewayConnection,
    OnGatewayDisconnect,
    MessageBody,
    ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { OnEvent } from '@nestjs/event-emitter';
import { Logger } from '@nestjs/common';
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
export class WorkflowGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(WorkflowGateway.name);

    handleConnection(client: Socket) {
        const identity = authenticateSocket(client.handshake);
        if (!identity || !identity.companyId) {
            // No token, a bad one, or a system admin with no company picked:
            // there is no company feed to give it.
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
