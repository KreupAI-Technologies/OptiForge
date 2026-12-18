import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { UserTaskService } from '../services/user-task.service';

@Controller('api/workflow/tasks')
export class UserTaskController {
    constructor(
        private readonly taskService: UserTaskService,
    ) { }

    @Get('inbox/:userId')
    async getUserInbox(
        @Param('userId') userId: string,
        @Query('status') status?: string,
        @Query('priority') priority?: string,
        @Query('module') module?: string,
        @Query('taskType') taskType?: string
    ) {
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
    async getTaskCounts(@Param('userId') userId: string) {
        const counts = await this.taskService.getTaskCounts(userId);
        return {
            success: true,
            data: counts,
        };
    }

    @Get(':taskId')
    async getTask(@Param('taskId') taskId: string) {
        const task = await this.taskService.getTaskById(taskId);
        return {
            success: true,
            data: task,
        };
    }

    @Post('action')
    async performTaskAction(
        @Body() body: {
            taskId: string;
            userId: string;
            action: string;
            comment?: string;
        }
    ) {
        const task = await this.taskService.updateTaskStatus(
            body.taskId,
            body.userId,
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
