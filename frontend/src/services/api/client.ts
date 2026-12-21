import { config } from '@/lib/config';

// Base API URL — reads from env variable set in .env.local
const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_URL ?? config.apiUrl ?? 'http://localhost:3001/api/v1';

export interface ApiResponse<T> {
    success: boolean;
    data: T;
    message?: string;
}

/** Structured API error with HTTP status code and body message */
export class ApiError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        /** The parsed JSON error body, when there was one (e.g. row-level import errors). */
        public readonly body?: unknown,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

/**
 * Parse a failed Response into an ApiError.
 * Attempts to read a JSON { message } body first, falls back to statusText.
 */
async function parseError(response: Response): Promise<ApiError> {
    let message = response.statusText || `HTTP ${response.status}`;
    let body: any;
    try {
        body = await response.json();
        if (body?.message) message = Array.isArray(body.message) ? body.message.join('; ') : body.message;
    } catch {
        // keep statusText fallback
    }
    return new ApiError(response.status, message, body);
}

/** Redirect to login when the server returns 401 */
function handle401(): void {
    if (typeof window !== 'undefined') {
        localStorage.removeItem('user');
        window.location.href = '/login';
    }
}

/** Shared fetch options used on every request */
function baseOptions(): RequestInit {
    return {
        credentials: 'include',          // send HttpOnly JWT cookie automatically
        headers: { 'Content-Type': 'application/json' },
    };
}

/** JSON bodies are serialised; FormData goes as multipart (the browser sets the boundary). */
function withBody(data: unknown): RequestInit {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
        return { credentials: 'include', body: data };
    }
    return { ...baseOptions(), body: JSON.stringify(data) };
}

export class ApiClient {
    private baseUrl: string;

    constructor(baseUrl = API_BASE_URL) {
        this.baseUrl = baseUrl;
    }

    private async handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
        if (response.status === 401) {
            handle401();
            throw new ApiError(401, 'Unauthorized');
        }
        if (!response.ok) {
            throw await parseError(response);
        }
        // Most endpoints answer with bare JSON (an entity or an array), some
        // with an envelope that already has `data`. Callers read `.data`, so
        // wrap the bare ones; an empty body (204) is `data: undefined`.
        const text = await response.text();
        const body: unknown = text ? JSON.parse(text) : undefined;
        if (body && typeof body === 'object' && !Array.isArray(body) && 'data' in body) {
            return body as ApiResponse<T>;
        }
        return { success: true, data: body as T };
    }

    async get<T>(endpoint: string): Promise<ApiResponse<T>> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            credentials: 'include',
            method: 'GET',
            ...baseOptions(),
        });
        return this.handleResponse<T>(response);
    }

    async post<T>(endpoint: string, data: unknown): Promise<ApiResponse<T>> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            credentials: 'include',
            method: 'POST',
            ...withBody(data),
        });
        return this.handleResponse<T>(response);
    }

    async put<T>(endpoint: string, data: unknown): Promise<ApiResponse<T>> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            credentials: 'include',
            method: 'PUT',
            ...withBody(data),
        });
        return this.handleResponse<T>(response);
    }

    async patch<T>(endpoint: string, data: unknown): Promise<ApiResponse<T>> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            credentials: 'include',
            method: 'PATCH',
            ...withBody(data),
        });
        return this.handleResponse<T>(response);
    }

    async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            credentials: 'include',
            method: 'DELETE',
            ...baseOptions(),
        });
        return this.handleResponse<T>(response);
    }

    /** Generic request method for flexible HTTP calls */
    async request<T>(options: {
        url: string;
        method: string;
        data?: unknown;
        headers?: Record<string, string>;
    }): Promise<ApiResponse<T>> {
        const response = await fetch(`${this.baseUrl}${options.url}`, {
            credentials: 'include',
            method: options.method,
            ...baseOptions(),
            body: options.data ? JSON.stringify(options.data) : undefined,
            headers: {
                ...baseOptions().headers,
                ...options.headers,
            },
        });
        return this.handleResponse<T>(response);
    }
}

export const apiClient = new ApiClient();
