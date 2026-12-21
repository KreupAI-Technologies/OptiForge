import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { Attendance, AttendanceStatus } from '../entities/attendance.entity';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { FieldAttendanceService } from '../../project-management/services/field-attendance.service';
import { dayStatistics, monthSummary } from './attendance-stats';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const STATUSES = new Set<string>(Object.values(AttendanceStatus));

export interface AttendanceListFilters {
  employeeId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  date?: string;
  limit?: string | number;
}

export interface BulkAttendanceRow {
  employeeId: string;
  date: string;
  status: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  remarks?: string | null;
  location?: string | null;
}

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Attendance)
    private readonly repository: Repository<Attendance>,
  ) {}

  async create(createDto: any): Promise<any> {
    const entity = this.repository.create(createDto) as unknown as Attendance;
    if (!entity.workingHours && entity.checkInTime && entity.checkOutTime) {
      entity.workingHours = this.calculateWorkingHours(entity.checkInTime, entity.checkOutTime);
    }
    return await this.repository.save(entity);
  }

  async syncBiometricLogs(deviceId: string, logs: any[]): Promise<any> {
    const results = [];
    for (const log of logs) {
      let attendance = await this.repository.findOne({
        where: { employeeId: log.employeeId, date: log.date },
      });

      if (!attendance) {
        attendance = this.repository.create({
          employeeId: log.employeeId,
          date: log.date,
          status: 'Present' as any,
          isManualEntry: false,
          deviceId: deviceId,
          biometricLogs: [],
        });
      }

      attendance.biometricLogs = attendance.biometricLogs || [];
      attendance.biometricLogs.push({
        time: log.time,
        type: log.type,
        deviceId: deviceId,
      });

      if (log.type === 'IN' && (!attendance.checkInTime || log.time < attendance.checkInTime)) {
        attendance.checkInTime = log.time;
      }
      if (log.type === 'OUT' && (!attendance.checkOutTime || log.time > attendance.checkOutTime)) {
        attendance.checkOutTime = log.time;
      }

      if (attendance.checkInTime && attendance.checkOutTime) {
        attendance.workingHours = this.calculateWorkingHours(
          attendance.checkInTime,
          attendance.checkOutTime,
        );
      }

      results.push(await this.repository.save(attendance));
    }
    return results;
  }

  private calculateWorkingHours(checkIn: string, checkOut: string): number {
    const [inH, inM] = checkIn.split(':').map(Number);
    const [outH, outM] = checkOut.split(':').map(Number);
    const totalMinutes = outH * 60 + outM - (inH * 60 + inM);
    return Math.max(0, Number((totalMinutes / 60).toFixed(2)));
  }

  /** Rows with the employee (name, code, department), newest first. */
  async findAll(filters: AttendanceListFilters = {}): Promise<Attendance[]> {
    const q = this.repository
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.employee', 'e')
      .leftJoinAndSelect('e.department', 'd')
      .orderBy('a.date', 'DESC')
      .addOrderBy('a.checkInTime', 'ASC');
    if (filters.employeeId)
      q.andWhere('a.employeeId = :employeeId', { employeeId: filters.employeeId });
    if (filters.status) {
      if (!STATUSES.has(filters.status))
        throw new BadRequestException(`Unknown status ${filters.status}`);
      q.andWhere('a.status = :status', { status: filters.status });
    }
    const day = (key: 'date' | 'startDate' | 'endDate') => {
      const v = filters[key];
      if (v === undefined || v === '') return undefined;
      if (!DATE.test(String(v))) throw new BadRequestException(`${key} must be YYYY-MM-DD`);
      return String(v);
    };
    const on = day('date');
    const from = day('startDate');
    const to = day('endDate');
    if (on) q.andWhere('a.date = :on', { on });
    if (from) q.andWhere('a.date >= :from', { from });
    if (to) q.andWhere('a.date <= :to', { to });
    const limit = Math.min(Math.max(Number(filters.limit) || 500, 1), 2000);
    return q.take(limit).getMany();
  }

  /** Today's (APP_TIMEZONE) counts across active employees. */
  async todayStatistics() {
    const { date } = FieldAttendanceService.localNow();
    const rows = await this.repository.find({ where: { date: date as any } });
    const active = await this.repository.manager.getRepository(Employee).count({
      where: { status: In([EmployeeStatus.ACTIVE, EmployeeStatus.ON_PROBATION]) },
    });
    return { date, ...dayStatistics(rows, active) };
  }

  async monthSummary(employeeId: string, month: number, year: number) {
    if (!(month >= 1 && month <= 12) || !(year >= 2000 && year <= 2100)) {
      throw new BadRequestException('month must be 1-12 and year a four-digit year');
    }
    const employee = await this.repository.manager
      .getRepository(Employee)
      .findOne({ where: { id: employeeId } });
    if (!employee) throw new NotFoundException(`Employee ${employeeId} not found`);
    const from = `${year}-${String(month).padStart(2, '0')}-01`;
    const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const rows = await this.repository.find({
      where: { employeeId, date: Between(from, to) as any },
    });
    const name =
      employee.fullName || [employee.firstName, employee.lastName].filter(Boolean).join(' ');
    return { employeeId, employeeName: name, month, year, ...monthSummary(rows) };
  }

  /**
   * Marks many employees at once: one row per employee and date (the table's
   * unique key), updating a row that already exists. All or nothing.
   */
  async bulkMark(rows: BulkAttendanceRow[], enteredBy?: string): Promise<Attendance[]> {
    if (!Array.isArray(rows) || rows.length === 0)
      throw new BadRequestException('No attendance rows');
    if (rows.length > 1000) throw new BadRequestException('At most 1000 rows at once');
    rows.forEach((r, i) => {
      if (!r?.employeeId) throw new BadRequestException(`Row ${i + 1}: employee is required`);
      if (!DATE.test(String(r.date)))
        throw new BadRequestException(`Row ${i + 1}: date must be YYYY-MM-DD`);
      if (!STATUSES.has(r.status))
        throw new BadRequestException(`Row ${i + 1}: unknown status ${r.status}`);
      for (const t of [r.checkInTime, r.checkOutTime]) {
        if (t && !TIME.test(t)) throw new BadRequestException(`Row ${i + 1}: times must be HH:MM`);
      }
    });
    return this.repository.manager.transaction(async (m) => {
      const repo = m.getRepository(Attendance);
      const saved: Attendance[] = [];
      for (const r of rows) {
        const row =
          (await repo.findOne({ where: { employeeId: r.employeeId, date: r.date as any } })) ??
          repo.create({ employeeId: r.employeeId, date: r.date as any });
        Object.assign(row, {
          status: r.status as AttendanceStatus,
          checkInTime: r.checkInTime || null,
          checkOutTime: r.checkOutTime || null,
          remarks: r.remarks ?? row.remarks ?? null,
          location: r.location ?? row.location ?? null,
          isManualEntry: true,
          enteredBy: enteredBy ?? row.enteredBy ?? null,
        });
        row.workingHours =
          row.checkInTime && row.checkOutTime
            ? this.calculateWorkingHours(row.checkInTime, row.checkOutTime)
            : 0;
        saved.push(await repo.save(row));
      }
      return saved;
    });
  }

  async findOne(id: string): Promise<any> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`Attendance with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, updateDto: any): Promise<any> {
    const entity = await this.findOne(id);
    Object.assign(entity, updateDto);
    if (updateDto?.checkInTime !== undefined || updateDto?.checkOutTime !== undefined) {
      entity.workingHours =
        entity.checkInTime && entity.checkOutTime
          ? this.calculateWorkingHours(entity.checkInTime, entity.checkOutTime)
          : 0;
    }
    return await this.repository.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repository.remove(entity);
  }
}
