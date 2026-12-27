import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { In, Repository } from 'typeorm';
import { Employee } from '../../hr/entities/employee.entity';
import { inTerritory, territoryPerformance } from '../engines/territory-performance';
import { CrmSalesTeamMember } from '../entities/crm-sales-team-member.entity';
import { Lead } from '../entities/lead.entity';
import { SalesTerritory } from '../entities/sales-territory.entity';

@Injectable()
export class SalesTerritoryService {
  constructor(
    @InjectRepository(SalesTerritory)
    private readonly territoryRepository: Repository<SalesTerritory>,
    @InjectRepository(Lead)
    private readonly leads: Repository<Lead>,
    @InjectRepository(CrmSalesTeamMember)
    private readonly members: Repository<CrmSalesTeamMember>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
  ) {}

  /** Territories with their assignee's name and the results of the leads inside them. */
  private async withResults(territories: SalesTerritory[]) {
    const ids = territories.map((t) => t.assignedUserId).filter((id) => isUUID(id));
    const [leads, members, employees] = await Promise.all([
      this.leads.find(),
      this.members.find(),
      this.employees.find({ where: { id: In(ids) } }),
    ]);
    return territories.map((t) => {
      // The screens store an employee; older rows name a sales team member.
      const employee = employees.find((e) => e.id === t.assignedUserId);
      const name = employee && (employee.fullName || `${employee.firstName} ${employee.lastName}`);
      const keys = [t.assignedUserId, employee?.companyEmail, name].filter(Boolean);
      const member = members.find((m) =>
        [m.id, m.email, m.name].some((k) => k && keys.includes(k)),
      );
      return {
        ...t,
        assignedUserName: name ?? member?.name ?? null,
        ...territoryPerformance(
          leads.filter((l) => inTerritory(t, l)),
          Number(member?.quota) || 0,
        ),
      };
    });
  }

  async findAll() {
    return this.withResults(await this.territoryRepository.find({ order: { priority: 'DESC' } }));
  }

  async findOneWithResults(id: string) {
    return (await this.withResults([await this.findOne(id)]))[0];
  }

  async findOne(id: string): Promise<SalesTerritory> {
    const territory = await this.territoryRepository.findOne({ where: { id } });
    if (!territory) {
      throw new NotFoundException(`Territory with ID ${id} not found`);
    }
    return territory;
  }

  async create(data: Partial<SalesTerritory>): Promise<SalesTerritory> {
    const territory = this.territoryRepository.create(data);
    return await this.territoryRepository.save(territory);
  }

  async update(id: string, data: Partial<SalesTerritory>): Promise<SalesTerritory> {
    const territory = await this.findOne(id);
    Object.assign(territory, data);
    return await this.territoryRepository.save(territory);
  }

  async remove(id: string): Promise<void> {
    const territory = await this.findOne(id);
    await this.territoryRepository.remove(territory);
  }
}
