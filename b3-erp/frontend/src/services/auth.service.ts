import apiClient from '@/lib/api-client';

/**
 * Auth Service
 * Wraps the NestJS domain-backend `/auth` routes. Uses the shared api-client
 * (axios with `withCredentials`), so the HttpOnly access-token cookie is sent
 * automatically and expired tokens are transparently refreshed.
 */

/** Shape returned by `GET /auth/profile` (see AuthService.getProfile). */
export interface AuthProfile {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  userType: string;
  isSystemAdmin: boolean;
  roles: string[];
  permissions: string[];
  phoneNumber?: string | null;
  department?: string | null;
  designation?: string | null;
  location?: string | null;
}

/** The fields a user may change on their own profile. */
export interface OwnProfileUpdate {
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  location?: string;
}

class AuthService {
  private baseUrl = '/auth';

  /** Fetch the current authenticated user's profile. */
  async getProfile(): Promise<AuthProfile> {
    const { data } = await apiClient.get<AuthProfile>(`${this.baseUrl}/profile`);
    return data;
  }

  /** Save the signed-in user's own name, phone and location. */
  async updateProfile(body: OwnProfileUpdate): Promise<AuthProfile> {
    const { data } = await apiClient.patch<AuthProfile>(`${this.baseUrl}/profile`, body);
    return data;
  }
}

export const authService = new AuthService();
export default authService;
