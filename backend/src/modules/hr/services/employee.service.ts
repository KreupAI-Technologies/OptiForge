import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { CreateEmployeeDto, UpdateEmployeeDto, EmployeeResponseDto } from '../dto';
import { assertStatusFor } from '../../../common/approvals/edit-status';

const LEFT = [EmployeeStatus.RESIGNED, EmployeeStatus.TERMINATED, EmployeeStatus.RETIRED];

const countBy = (values: string[]) =>
  values.reduce<Record<string, number>>((n, v) => ({ ...n, [v]: (n[v] ?? 0) + 1 }), {});

/**
 * Headcount figures of the HR dashboard. Attrition is the share of leavers in
 * the last twelve months over the average headcount of that period.
 */
export function employeeStatistics(
  employees: Pick<
    Employee,
    'status' | 'joiningDate' | 'lastWorkingDay' | 'relievingDate' | 'department'
  >[],
  now: Date,
) {
  const present = employees.filter((e) => !LEFT.includes(e.status));
  const yearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  const since = (value: Date | string | null, from: Date) => {
    const at = value ? new Date(value) : null;
    return !!at && at >= from && at <= now;
  };
  const leavers = employees.filter(
    (e) => LEFT.includes(e.status) && since(e.lastWorkingDay ?? e.relievingDate, yearAgo),
  );
  // Everyone hired in the period, also those who left again within it.
  const joiners = [...present, ...leavers].filter((e) => since(e.joiningDate, yearAgo)).length;
  const average = (present.length + (present.length - joiners + leavers.length)) / 2;

  return {
    totalEmployees: present.length,
    activeEmployees: present.filter((e) => e.status === EmployeeStatus.ACTIVE).length,
    onLeaveEmployees: present.filter((e) => e.status === EmployeeStatus.ON_LEAVE).length,
    newHiresThisMonth: present.filter((e) =>
      since(e.joiningDate, new Date(now.getFullYear(), now.getMonth(), 1)),
    ).length,
    attritionRate: average > 0 ? Math.round((leavers.length / average) * 1000) / 10 : 0,
    employeesByDepartment: countBy(present.map((e) => e.department?.name ?? 'Unassigned')),
    employeesByStatus: countBy(employees.map((e) => e.status)),
  };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

@Injectable()
export class EmployeeService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: CreateEmployeeDto): Promise<EmployeeResponseDto> {
    // A code left blank is numbered from the company's employee series.
    const employeeCode =
      createDto.employeeCode?.trim() ||
      (await nextDocumentNumber(this.employeeRepository, 'employeeCode', {
        prefix: 'EMP-',
        width: 5,
      }));
    const existing = await this.employeeRepository.findOne({
      where: { employeeCode },
    });

    if (existing) {
      throw new BadRequestException(`Employee with code ${employeeCode} already exists`);
    }

    const middleName = createDto.middleName || '';
    const fullName = `${createDto.firstName} ${middleName} ${createDto.lastName}`
      .replace(/\s+/g, ' ')
      .trim();

    const employee = this.employeeRepository.create({
      ...createDto,
      employeeCode,
      fullName,
    });

    const saved = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(saved);
  }

  async findAll(filters?: any): Promise<EmployeeResponseDto[]> {
    const query = this.employeeRepository
      .createQueryBuilder('employee')
      .leftJoinAndSelect('employee.department', 'department')
      .leftJoinAndSelect('employee.designation', 'designation');

    if (filters?.departmentId) {
      query.andWhere('employee.departmentId = :departmentId', {
        departmentId: filters.departmentId,
      });
    }

    if (filters?.status) {
      query.andWhere('employee.status = :status', { status: filters.status });
    }

    if (filters?.search) {
      query.andWhere(
        '(employee.fullName ILIKE :search OR employee.employeeCode ILIKE :search OR employee.personalEmail ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('employee.fullName', 'ASC');
    const employees = await query.getMany();
    return employees.map((e) => this.mapToResponseDto(e));
  }

  /** By id, or by employee code: many HR and finance records keep only the code. */
  async findOne(id: string): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({
      where: UUID.test(id) ? { id } : { employeeCode: id },
      relations: ['department', 'designation'],
    });

    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    return this.mapToResponseDto(employee);
  }

  async update(id: string, updateDto: UpdateEmployeeDto): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    if (updateDto.firstName || updateDto.lastName) {
      const firstName = updateDto.firstName || employee.firstName;
      const middleName = updateDto.middleName || employee.middleName || '';
      const lastName = updateDto.lastName || employee.lastName;
      const fullName = `${firstName} ${middleName} ${lastName}`.replace(/\s+/g, ' ').trim();
      (updateDto as Record<string, any>).fullName = fullName;
    }

    Object.assign(employee, updateDto);
    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }
    await this.employeeRepository.remove(employee);
  }

  // Special HR Operations
  async onboard(id: string, data: any): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    employee.status = EmployeeStatus.ON_PROBATION;
    if (data.confirmationDate) {
      employee.confirmationDate = data.confirmationDate;
    }
    if (data.probationEndDate) {
      employee.probationEndDate = data.probationEndDate;
    }

    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async confirm(id: string): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    // Confirmation ends probation; it must not reactivate someone who left.
    assertStatusFor(employee.status, [EmployeeStatus.ON_PROBATION], 'confirm', 'employee');
    employee.status = EmployeeStatus.ACTIVE;
    employee.confirmationDate = new Date();

    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async transfer(
    id: string,
    data: { departmentId: string; designationId?: string; location?: string },
  ): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    employee.departmentId = data.departmentId;
    if (data.designationId) {
      employee.designationId = data.designationId;
    }
    if (data.location) {
      employee.workLocation = data.location;
    }

    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async promote(
    id: string,
    data: { designationId: string; newSalary?: number },
  ): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    employee.designationId = data.designationId;
    if (data.newSalary) {
      employee.basicSalary = data.newSalary;
      employee.grossSalary = data.newSalary;
    }

    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async terminate(
    id: string,
    data: { relievingDate: Date; lastWorkingDay: Date; exitReason: string },
  ): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    employee.status = EmployeeStatus.TERMINATED;
    employee.relievingDate = data.relievingDate;
    employee.lastWorkingDay = data.lastWorkingDay;
    employee.exitReason = data.exitReason;
    employee.isExited = true;

    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async resign(
    id: string,
    data: { relievingDate: Date; lastWorkingDay: Date; exitReason: string },
  ): Promise<EmployeeResponseDto> {
    const employee = await this.employeeRepository.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }

    employee.status = EmployeeStatus.RESIGNED;
    employee.relievingDate = data.relievingDate;
    employee.lastWorkingDay = data.lastWorkingDay;
    employee.exitReason = data.exitReason;
    employee.isExited = true;

    const updated = await this.employeeRepository.save(employee);
    return this.mapToResponseDto(updated);
  }

  async getStatistics() {
    const employees = await this.employeeRepository.find({ relations: { department: true } });
    return employeeStatistics(employees, new Date());
  }

  async getActiveCount(): Promise<number> {
    return await this.employeeRepository.count({
      where: { status: EmployeeStatus.ACTIVE },
    });
  }

  async getByDepartment(departmentId: string): Promise<EmployeeResponseDto[]> {
    const employees = await this.employeeRepository.find({
      where: { departmentId },
      order: { fullName: 'ASC' },
    });
    return employees.map((e) => this.mapToResponseDto(e));
  }

  private mapToResponseDto(employee: Employee): EmployeeResponseDto {
    return { ...employee } as any;
  }
}
