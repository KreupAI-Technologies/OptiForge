/** Skills matrix per support agent, skill requirements and training plans. */
import { apiClient, call } from './crm-api';

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'] as const;
export const GAP_PRIORITIES = ['High', 'Medium', 'Low'] as const;

export interface AgentSkill {
  skillName: string;
  category: string;
  level: string;
  yearsExperience: number;
  certifications: string[];
  lastUpdated?: string;
}

export interface SkillMatrixRow {
  id: string | null;
  agentId: string;
  agentName: string;
  team: string;
  avatar: string;
  skills: AgentSkill[];
  totalSkills: number;
  expertLevel: number;
  certifications: number;
}

export interface SkillRequirement {
  id: string;
  skill: string;
  category: string | null;
  requiredAgents: number;
  minimumLevel: string;
  priority: string;
}

export interface TrainingPlan {
  id: string;
  agentId: string;
  agentName: string;
  skill: string;
  category: string | null;
  targetLevel: string;
  dueDate: string | null;
  status: 'Planned' | 'In Progress' | 'Completed' | 'Cancelled';
  notes: string | null;
  certification: string | null;
  completedAt: string | null;
  createdAt: string;
}

const base = '/support/team/skill-matrix';

export const teamSkills = {
  matrix: () => call<SkillMatrixRow[]>(() => apiClient.get(base), 'Could not load the skills matrix'),
  setSkills: (agentId: string, skills: AgentSkill[]) =>
    call<unknown>(
      () => apiClient.put(`${base}/agents/${agentId}`, {
        skills: skills.map(({ skillName, category, level, yearsExperience, certifications }) => ({ skillName, category, level, yearsExperience, certifications })),
      }),
      'Could not save the skills',
    ),
  requirements: {
    list: () => call<SkillRequirement[]>(() => apiClient.get(`${base}/requirements`), 'Could not load skill requirements'),
    save: (id: string | null, body: Omit<SkillRequirement, 'id' | 'category'> & { category?: string }) =>
      call<SkillRequirement>(
        () => (id ? apiClient.put(`${base}/requirements/${id}`, body) : apiClient.post(`${base}/requirements`, body)),
        'Could not save the requirement',
      ),
    remove: (id: string) => call<unknown>(() => apiClient.delete(`${base}/requirements/${id}`), 'Could not delete the requirement'),
  },
  training: {
    list: () => call<TrainingPlan[]>(() => apiClient.get(`${base}/training`), 'Could not load training plans'),
    plan: (body: { agentIds: string[]; skill: string; category?: string; targetLevel?: string; dueDate?: string; notes?: string }) =>
      call<TrainingPlan[]>(() => apiClient.post(`${base}/training`, body), 'Could not plan the training'),
    setStatus: (id: string, status: TrainingPlan['status'], certification?: string) =>
      call<TrainingPlan>(() => apiClient.post(`${base}/training/${id}/status`, { status, certification }), 'Could not update the training'),
  },
};

const rank = (level: string) => SKILL_LEVELS.indexOf(level as (typeof SKILL_LEVELS)[number]);

/** Agents who have a requirement's skill at or above its minimum level. */
export const qualifiedAgents = (rows: SkillMatrixRow[], r: SkillRequirement) =>
  rows.filter(a => a.skills.some(s => s.skillName.trim().toLowerCase() === r.skill.trim().toLowerCase() && rank(s.level) >= rank(r.minimumLevel)));
