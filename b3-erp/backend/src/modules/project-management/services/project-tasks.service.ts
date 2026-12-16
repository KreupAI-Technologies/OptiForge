import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProjectTask } from '../entities/project-task.entity';
import { CreateProjectTaskDto, UpdateProjectTaskDto } from '../dto/project-task.dto';

@Injectable()
export class ProjectTasksService {
    constructor(
        @InjectRepository(ProjectTask)
        private taskRepository: Repository<ProjectTask>,
    ) { }

    async create(createTaskDto: CreateProjectTaskDto): Promise<ProjectTask> {
        const task = this.taskRepository.create(createTaskDto);
        return this.taskRepository.save(task);
    }

    async findAll(projectId: string): Promise<ProjectTask[]> {
        return this.taskRepository.find({
            where: { projectId },
            order: { createdAt: 'ASC' },
            relations: ['subtasks', 'parentTask']
        });
    }

    async findOne(id: string): Promise<ProjectTask> {
        const task = await this.taskRepository.findOne({
            where: { id },
            relations: ['subtasks', 'parentTask']
        });
        if (!task) {
            throw new NotFoundException(`Task with ID ${id} not found`);
        }
        return task;
    }

    async update(id: string, updateTaskDto: UpdateProjectTaskDto): Promise<ProjectTask> {
        const task = await this.findOne(id);
        if (updateTaskDto.dependencies) {
            await this.checkDependencies(task, updateTaskDto.dependencies);
        }
        const { subtasks: _s, parentTask: _p, ...plain } = task as any;
        const next = { ...plain, ...updateTaskDto } as ProjectTask;
        const start = next.startDate ? String(next.startDate).slice(0, 10) : null;
        const end = next.endDate ? String(next.endDate).slice(0, 10) : null;
        if (start && end && end < start) {
            throw new BadRequestException('The end date is before the start date');
        }
        if (updateTaskDto.progress !== undefined && (updateTaskDto.progress < 0 || updateTaskDto.progress > 100)) {
            throw new BadRequestException('progress must be between 0 and 100');
        }
        if (updateTaskDto.status && /^complet/i.test(updateTaskDto.status) && updateTaskDto.progress === undefined) {
            next.progress = 100;
        }
        await this.taskRepository.save(next);
        return this.findOne(id);
    }

    /** Dependencies must be other tasks of the same project and must not form a cycle. */
    private async checkDependencies(task: ProjectTask, ids: string[]): Promise<void> {
        if (ids.includes(task.id)) throw new BadRequestException('A task cannot depend on itself');
        if (!ids.length) return;
        const siblings = await this.taskRepository.find({ where: { projectId: task.projectId } });
        const byId = new Map(siblings.map((t) => [t.id, t]));
        for (const d of ids) {
            if (!byId.has(d)) throw new BadRequestException(`Task ${d} is not in this project`);
        }
        const deps = (t?: ProjectTask): string[] => (Array.isArray(t?.dependencies) ? t!.dependencies : []);
        const stack = [...ids];
        const seen = new Set<string>();
        while (stack.length) {
            const cur = stack.pop()!;
            if (cur === task.id) throw new BadRequestException('These dependencies would create a cycle');
            if (seen.has(cur)) continue;
            seen.add(cur);
            stack.push(...deps(byId.get(cur)));
        }
    }

    async remove(id: string): Promise<void> {
        const result = await this.taskRepository.delete(id);
        if (result.affected === 0) {
            throw new NotFoundException(`Task with ID ${id} not found`);
        }
    }
}
