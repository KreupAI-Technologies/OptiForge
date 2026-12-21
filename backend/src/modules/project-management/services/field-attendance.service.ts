import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Attendance, AttendanceStatus } from '../../hr/entities/attendance.entity';
import { Employee } from '../../hr/entities/employee.entity';
import { Project } from '../../project/entities/project.entity';
import { ProjectResource } from '../entities/project-resource.entity';
import { InstallationTeamAssignment } from '../entities/installation-team-assignment.entity';
import { PmResourceAllocationEntity as PmResourceAllocation } from '../entities/pm-resource-allocation.entity';

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** One site visit inside a day's attendance (metadata.fieldVisits). */
export interface FieldVisit {
  projectId: string;
  projectName: string;
  checkIn: string;
  checkOut?: string;
  checkInLocation?: GeoPoint;
  checkOutLocation?: GeoPoint;
  workSummary?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOSED_PROJECT = ['completed', 'cancelled', 'Completed', 'Cancelled', 'closed', 'Closed'];

/**
 * Field engineers check in and out of project sites. Each check-in is a visit
 * on the engineer's HR attendance row for the day (hr_attendance), so site
 * time shows up in attendance and payroll like any other punch. Dates and
 * times are in APP_TIMEZONE (default UTC).
 */
@Injectable()
export class FieldAttendanceService {
  constructor(
    @InjectRepository(Attendance) private readonly attendance: Repository<Attendance>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(ProjectResource) private readonly resources: Repository<ProjectResource>,
    @InjectRepository(InstallationTeamAssignment)
    private readonly installers: Repository<InstallationTeamAssignment>,
    @InjectRepository(PmResourceAllocation)
    private readonly allocations: Repository<PmResourceAllocation>,
  ) {}

  /** Local date (YYYY-MM-DD) and time (HH:MM) now. */
  static localNow(now = new Date(), timeZone = process.env.APP_TIMEZONE || 'UTC') {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      time: `${parts.hour}:${parts.minute}`,
    };
  }

  static hoursBetween(from: string, to: string): number {
    const [fh, fm] = from.split(':').map(Number);
    const [th, tm] = to.split(':').map(Number);
    return Math.max(0, Number(((th * 60 + tm - (fh * 60 + fm)) / 60).toFixed(2)));
  }

  private async me(): Promise<Employee> {
    const ref = TenantContext.current()?.employeeId;
    if (!ref) throw new BadRequestException('Your user is not linked to an employee record');
    const employee = await this.employees.findOne({
      where: UUID.test(ref) ? [{ id: ref }, { employeeCode: ref }] : { employeeCode: ref },
    });
    if (!employee) throw new BadRequestException(`No employee record for ${ref}`);
    return employee;
  }

  private visits(row: Attendance | null): FieldVisit[] {
    return Array.isArray(row?.metadata?.fieldVisits) ? [...row!.metadata.fieldVisits] : [];
  }

  private async today(employee: Employee) {
    const { date, time } = FieldAttendanceService.localNow();
    const row = await this.attendance.findOne({
      where: { employeeId: employee.id, date: date as any },
    });
    return { date, time, row };
  }

  /** The signed-in engineer's attendance today and the open site visit, if any. */
  async status() {
    const employee = await this.me();
    const { date, row } = await this.today(employee);
    const visits = this.visits(row);
    return {
      date,
      employeeId: employee.id,
      checkInTime: row?.checkInTime ?? null,
      checkOutTime: row?.checkOutTime ?? null,
      workingHours: row?.workingHours ?? 0,
      openVisit: visits.find((v) => !v.checkOut) ?? null,
      visits,
    };
  }

  async checkIn(input: { projectId: string; location?: GeoPoint }) {
    if (!input?.projectId)
      throw new BadRequestException('Choose the project you are checking in to');
    const project = await this.projects.findOne({ where: { id: input.projectId } });
    if (!project) throw new NotFoundException('Project not found');
    const employee = await this.me();
    const { date, time, row } = await this.today(employee);
    const visits = this.visits(row);
    const open = visits.find((v) => !v.checkOut);
    if (open)
      throw new ConflictException(`Already checked in at ${open.projectName}; check out first`);

    visits.push({
      projectId: project.id,
      projectName: project.name,
      checkIn: time,
      checkInLocation: this.point(input.location),
    });
    const entity =
      row ??
      this.attendance.create({
        employeeId: employee.id,
        date: date as any,
        status: AttendanceStatus.ON_DUTY,
        isManualEntry: false,
        deviceId: 'mobile-field',
        biometricLogs: [],
      });
    entity.checkInTime =
      entity.checkInTime && entity.checkInTime < time ? entity.checkInTime : time;
    entity.location = project.location || project.name;
    const at = this.point(input.location);
    if (at)
      entity.geoLocation = { latitude: at.lat, longitude: at.lng, address: project.location ?? '' };
    entity.biometricLogs = [
      ...(entity.biometricLogs ?? []),
      { time, type: 'IN', deviceId: 'mobile-field' },
    ];
    entity.metadata = { ...(entity.metadata ?? {}), fieldVisits: visits };
    await this.attendance.save(entity);
    return this.status();
  }

  async checkOut(input: { location?: GeoPoint; workSummary?: string }) {
    const employee = await this.me();
    const { time, row } = await this.today(employee);
    const visits = this.visits(row);
    const open = visits.find((v) => !v.checkOut);
    if (!row || !open) throw new ConflictException('You are not checked in');
    open.checkOut = time;
    open.checkOutLocation = this.point(input?.location);
    open.workSummary = input?.workSummary?.trim() || undefined;
    row.checkOutTime = time;
    row.workingHours = row.checkInTime
      ? FieldAttendanceService.hoursBetween(row.checkInTime, time)
      : 0;
    row.biometricLogs = [
      ...(row.biometricLogs ?? []),
      { time, type: 'OUT', deviceId: 'mobile-field' },
    ];
    row.metadata = { ...(row.metadata ?? {}), fieldVisits: visits };
    await this.attendance.save(row);
    return this.status();
  }

  /**
   * Open projects the signed-in user works on: project manager, project team
   * member, installation team member or holder of a resource allocation.
   */
  async mySchedule() {
    const ctx = TenantContext.current();
    const employee = await this.me().catch(() => null);
    const ids = [ctx?.userId, ctx?.employeeId, employee?.id, employee?.employeeCode].filter(
      (v): v is string => !!v,
    );
    if (!ids.length) return [];
    const [team, installs, allocs] = await Promise.all([
      this.resources.find({ where: { userId: In(ids) } }),
      this.installers.find({ where: { installerId: In(ids), isActive: true } }),
      this.allocations.find({ where: { resourceId: In(ids) } }),
    ]);
    const roles = new Map<string, string>();
    for (const r of team) roles.set(r.projectId, r.role || 'Team member');
    for (const r of installs)
      if (!roles.has(r.projectId)) roles.set(r.projectId, r.role || 'Installer');
    for (const r of allocs)
      if (r.projectId && !roles.has(r.projectId)) roles.set(r.projectId, r.role || 'Allocated');

    const projects = await this.projects.find({
      where: [
        ...(roles.size ? [{ id: In([...roles.keys()]), status: Not(In(CLOSED_PROJECT)) }] : []),
        { projectManagerId: In(ids), status: Not(In(CLOSED_PROJECT)) },
        { managerId: In(ids), status: Not(In(CLOSED_PROJECT)) },
      ],
      order: { startDate: 'ASC' },
    });
    return projects.map((p) => ({
      id: p.id,
      projectId: p.id,
      projectCode: p.projectCode,
      name: p.name,
      location: p.location ?? '',
      status: p.status,
      startDate: p.startDate ?? p.plannedStart ?? null,
      endDate: p.endDate ?? p.plannedEnd ?? null,
      role: roles.get(p.id) ?? 'Project manager',
    }));
  }

  private point(p?: GeoPoint): GeoPoint | undefined {
    const lat = Number(p?.lat);
    const lng = Number(p?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0))
      return undefined;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180)
      throw new BadRequestException('Invalid location');
    return { lat, lng };
  }
}
