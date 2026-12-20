import { Controller, Get, Post, Body, Param, Query, Req, ForbiddenException } from '@nestjs/common';
import { resolveSelfServiceUserId } from '../../../common/access';
import { UserTaskService } from '../services/user-task.service';

@Controller('api/workflow/tasks')
export class UserTaskController {
    constructor(
        private readonly taskService: UserTaskService,
    ) { }

    @Get('inbox/:userId')
    async getUserInbox(
        @Req() req: any,
        @Param('userId') requestedUserId: string,
        @Query('status') status?: string,
        @Query('priority') priority?: string,
        @Query('module') module?: string,
        @Query('taskType') taskType?: string
    ) {
        // A user reads their own inbox; someone else's needs ADMIN_VIEW.
        const userId = resolveSelfServiceUserId(req.user, requestedUserId, 'ADMIN_VIEW');
        const tasks = await this.taskService.getUserInbox(userId, {
            status,
            priority,
            module,
            taskType,
        });

        return {
            success: true,
            data: tasks,
        };
    }

    @Get('counts/:userId')
    async getTaskCounts(@Req() req: any, @Param('userId') requestedUserId: string) {
        const userId = resolveSelfServiceUserId(req.user, requestedUserId, 'ADMIN_VIEW');
        const counts = await this.taskService.getTaskCounts(userId);
        return {
            success: true,
            data: counts,
        };
    }

    @Get(':taskId')
    async getTask(@Param('taskId') taskId: string, @Req() req: any) {
        // Only the approval's participants (or an administrator) see the task.
        const task = await this.taskService.getTaskById(taskId, req.user ?? {});
        return {
            success: true,
            data: task,
        };
    }

    @Post('action')
    async performTaskAction(
        @Req() req: any,
        @Body() body: {
            taskId: string;
            userId: string;
            action: string;
            comment?: string;
        }
    ) {
        // Decisions are always the signed-in user's own.
        const userId = req.user?.id;
        if (!userId) throw new ForbiddenException('Not authenticated');
        if (body.userId && body.userId !== userId) {
            throw new ForbiddenException('You can only act on your own tasks');
        }
        const task = await this.taskService.updateTaskStatus(
            body.taskId,
            userId,
            body.action,
            body.comment
        );

        return {
            success: true,
            data: task,
            message: `Task ${body.action}ed successfully`,
        };
    }
}
