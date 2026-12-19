import {
  Skill,
  SkillCategory,
  ProficiencyLevel,
  UserSkill,
  SkillStatus,
  SkillType,
  SkillCategoryStatus,
  ProficiencyLevelStatus,
  UserSkillStatus,
  CreateSkillDto,
  UpdateSkillDto,
  CreateUserSkillDto,
  UpdateUserSkillDto,
} from '@/types/skill';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export class SkillService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // Skill Category Methods
  static async getAllCategories(): Promise<SkillCategory[]> {
    return await this.request<SkillCategory[]>('/hr/skill-categories');
  }

  static async getCategoryById(id: string): Promise<SkillCategory> {
    return await this.request<SkillCategory>(`/hr/skill-categories/${id}`);
  }

  // Skill Methods
  static async getAllSkills(filters?: {
    categoryId?: string;
    skillType?: string;
    status?: string;
    search?: string;
  }): Promise<Skill[]> {

    const queryParams = new URLSearchParams();
    if (filters?.categoryId) queryParams.set('categoryId', filters.categoryId);
    if (filters?.skillType) queryParams.set('skillType', filters.skillType);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.search) queryParams.set('search', filters.search);

    return await this.request<Skill[]>(`/hr/skills?${queryParams.toString()}`);
  }

  static async getSkillById(id: string): Promise<Skill> {

    return await this.request<Skill>(`/hr/skills/${id}`);
  }

  static async getSkillByCode(code: string): Promise<Skill> {

    return await this.request<Skill>(`/hr/skills/code/${code}`);
  }

  static async getSkillsGroupedByCategory(): Promise<Record<string, Skill[]>> {

    return await this.request<Record<string, Skill[]>>('/hr/skills/grouped');
  }

  static async createSkill(data: CreateSkillDto): Promise<Skill> {

    return this.request<Skill>('/hr/skills', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateSkill(id: string, data: UpdateSkillDto): Promise<Skill> {

    return this.request<Skill>(`/hr/skills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteSkill(id: string): Promise<void> {

    await this.request<void>(`/hr/skills/${id}`, {
      method: 'DELETE',
    });
  }

  // Proficiency Level Methods
  static async getAllProficiencyLevels(): Promise<ProficiencyLevel[]> {
    return await this.request<ProficiencyLevel[]>('/hr/proficiency-levels');
  }

  // User Skill Methods
  static async getEmployeeSkills(employeeId: string): Promise<UserSkill[]> {
    return await this.request<UserSkill[]>(`/hr/user-skills/employee/${employeeId}`);
  }

  static async assignSkill(data: CreateUserSkillDto): Promise<UserSkill> {

    return await this.request<UserSkill>('/hr/user-skills', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateUserSkill(id: string, data: UpdateUserSkillDto): Promise<UserSkill> {

    return await this.request<UserSkill>(`/hr/user-skills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async removeUserSkill(id: string): Promise<void> {
    await this.request<void>(`/hr/user-skills/${id}`, {
      method: 'DELETE',
    });
  }

  // Analytics
  static async getSkillStatistics(): Promise<{
    totalSkills: number;
    activeSkills: number;
    totalCategories: number;
    skillsByCategory: Record<string, number>;
    skillsByType: Record<string, number>;
  }> {

    // In real implementation, this would be a dedicated endpoint
    const skills = await this.getAllSkills();
    const categories = await this.getAllCategories();

    const skillsByCategory: Record<string, number> = {};
    const skillsByType: Record<string, number> = {};

    skills.forEach((skill) => {
      const categoryName = skill.category?.name || 'Uncategorized';
      skillsByCategory[categoryName] = (skillsByCategory[categoryName] || 0) + 1;
      skillsByType[skill.skillType] = (skillsByType[skill.skillType] || 0) + 1;
    });

    return {
      totalSkills: skills.length,
      activeSkills: skills.filter((s) => s.status === SkillStatus.ACTIVE).length,
      totalCategories: categories.length,
      skillsByCategory,
      skillsByType,
    };
  }
}
