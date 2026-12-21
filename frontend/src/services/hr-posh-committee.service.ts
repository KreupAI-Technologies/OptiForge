/** POSH Internal Committee roster (NestJS hr/posh-committee). */
import apiClient from '@/lib/api-client';

export interface PoshCommitteeMember {
  id: string;
  employeeId: string | null;
  name: string;
  designation: string | null;
  role: 'Presiding Officer' | 'Member' | 'External Member' | string;
  gender: string | null;
  termFrom: string | null;
  termTo: string | null;
}

export type PoshCommitteeInput = Omit<PoshCommitteeMember, 'id'>;

export const poshCommitteeService = {
  async list(): Promise<PoshCommitteeMember[]> {
    return (await apiClient.get<PoshCommitteeMember[]>('/hr/posh-committee')).data;
  },
  async create(body: Partial<PoshCommitteeInput>): Promise<PoshCommitteeMember> {
    return (await apiClient.post<PoshCommitteeMember>('/hr/posh-committee', body)).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/posh-committee/${id}`);
  },
};

/**
 * Checks the committee against s.4 of the POSH Act 2013: a woman presiding
 * officer, at least two employee members, one external member, at least half
 * the members women, and every term within three years and current.
 */
export function poshCommitteeIssues(members: PoshCommitteeMember[], today = new Date().toISOString().slice(0, 10)): string[] {
  const current = members.filter((m) => (!m.termFrom || m.termFrom <= today) && (!m.termTo || m.termTo >= today));
  const issues: string[] = [];
  const presiding = current.filter((m) => m.role === 'Presiding Officer');
  if (presiding.length !== 1) issues.push('Needs exactly one presiding officer in term');
  else if (presiding[0].gender !== 'Female') issues.push('The presiding officer must be a woman');
  if (current.filter((m) => m.role === 'Member').length < 2) issues.push('Needs at least two employee members');
  if (!current.some((m) => m.role === 'External Member')) issues.push('Needs an external member (NGO or legal expert)');
  if (current.length && current.filter((m) => m.gender === 'Female').length * 2 < current.length) {
    issues.push('At least half the members must be women');
  }
  const long = members.filter((m) => {
    if (!m.termFrom || !m.termTo) return false;
    const years = (new Date(m.termTo).getTime() - new Date(m.termFrom).getTime()) / (365.25 * 86_400_000);
    return years > 3.01;
  });
  if (long.length) issues.push(`Term longer than three years: ${long.map((m) => m.name).join(', ')}`);
  return issues;
}

/** Mean days from filing to completion over closed complaints; null when none. */
export function avgResolutionDays(complaints: Array<{ filedDate?: string; actualCompletionDate?: string }>): number | null {
  const days = complaints
    .filter((c) => c.filedDate && c.actualCompletionDate)
    .map((c) => (new Date(c.actualCompletionDate!).getTime() - new Date(c.filedDate!).getTime()) / 86_400_000)
    .filter((d) => Number.isFinite(d) && d >= 0);
  return days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null;
}
