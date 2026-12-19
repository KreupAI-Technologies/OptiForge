/**
 * Skill matrix from HR records: skills (/hr/skills), employees' assessed
 * skills (/hr/user-skills), employees (/hr/employees) and required levels
 * from skill gaps (/hr/skill-gaps). Pure, so the screen and tests agree.
 */
import type { Certification, Employee, EmployeeSkill, Skill, SkillCategory, SkillLevel } from './SkillMatrixVisualization';

const level = (v: unknown): SkillLevel => {
  const n = Math.round(Number(v));
  return (Number.isFinite(n) ? Math.max(0, Math.min(5, n)) : 0) as SkillLevel;
};

/** The matrix groups skills into five buckets; the HR category name decides which. */
export function skillBucket(categoryName: string, skillName = ''): SkillCategory {
  const s = `${categoryName} ${skillName}`.toLowerCase();
  if (/safety|hse|ehs|first aid|fire|lockout/.test(s)) return 'safety';
  if (/quality|inspect|qc|qa|metrolog|six sigma|spc/.test(s)) return 'quality';
  if (/soft[ _-]?skill|communicat|leader|team|behaviou?r|management|language/.test(s)) return 'soft_skills';
  if (/operat|production|machine|assembl|weld|fabricat|cnc|press|maintenance/.test(s)) return 'operational';
  return 'technical';
}

const name = (e: any) => e?.fullName || [e?.firstName, e?.lastName].filter(Boolean).join(' ') || e?.employeeCode || String(e?.id ?? '');
const dept = (e: any) => e?.department?.name ?? e?.department?.departmentName ?? e?.departmentName ?? '—';
const role = (e: any) => e?.designation?.title ?? e?.designation?.name ?? e?.designationName ?? e?.jobTitle ?? '—';

export function toSkillMatrix(
  skills: any[],
  userSkills: any[],
  employees: any[],
  gaps: any[] = [],
  now = new Date(),
): { skills: Skill[]; employees: Employee[] } {
  const active = userSkills.filter((u) => u.isEnabled !== false && String(u.status ?? 'active').toLowerCase() !== 'inactive');
  const usedSkillIds = new Set(active.map((u) => String(u.skillId)));
  const skillRows = skills.filter((s) => usedSkillIds.has(String(s.id)) || gaps.some((g) => g.skillId === s.id));

  // Required level: the highest level any open gap asks for; per department where given.
  const required = new Map<string, number>();
  const requiredByDept = new Map<string, number>();
  for (const g of gaps) {
    const lv = Number(g.requiredProficiencyLevel) || 0;
    const k = String(g.skillId);
    required.set(k, Math.max(required.get(k) ?? 0, lv));
    if (g.departmentId) {
      const dk = `${g.departmentId}|${k}`;
      requiredByDept.set(dk, Math.max(requiredByDept.get(dk) ?? 0, lv));
    }
  }

  const outSkills: Skill[] = skillRows.map((s) => ({
    id: String(s.id),
    name: String(s.name ?? s.code),
    category: skillBucket(String(s.category?.name ?? ''), String(s.name ?? '')),
    requiredLevel: level(required.get(String(s.id)) ?? 0),
    description: String(s.description ?? ''),
  }));

  const byEmployee = new Map<string, any[]>();
  for (const u of active) byEmployee.set(String(u.employeeId), [...(byEmployee.get(String(u.employeeId)) ?? []), u]);
  const soon = now.getTime() + 30 * 86_400_000;

  const outEmployees: Employee[] = employees
    .filter((e) => byEmployee.has(String(e.id)))
    .map((e) => {
      const rows = byEmployee.get(String(e.id)) ?? [];
      const own: EmployeeSkill[] = rows.map((u) => {
        const k = String(u.skillId);
        const target = requiredByDept.get(`${e.departmentId}|${k}`) ?? required.get(k) ?? 0;
        return {
          skillId: k,
          currentLevel: level(u.proficiencyLevel),
          targetLevel: level(Math.max(target, Number(u.proficiencyLevel) || 0)),
          lastAssessed: new Date(u.lastAssessmentDate ?? u.updatedAt ?? now),
          assessedBy: String(u.verifiedByName ?? '—'),
        };
      });
      const certs: Certification[] = rows
        .filter((u) => u.certificateNumber || u.certificationDate || u.certificationExpiryDate)
        .map((u) => {
          const expiry = u.certificationExpiryDate ? new Date(u.certificationExpiryDate) : undefined;
          const t = expiry?.getTime();
          return {
            id: String(u.id),
            name: String(u.skill?.name ?? u.skillId),
            issuer: String(u.verifiedByName ?? u.certificateNumber ?? '—'),
            expiryDate: expiry,
            status: t != null && t < now.getTime() ? 'expired' : t != null && t <= soon ? 'expiring' : 'valid',
          };
        });
      return { id: String(e.id), name: name(e), role: role(e), department: dept(e), skills: own, certifications: certs };
    });

  return { skills: outSkills, employees: outEmployees };
}
