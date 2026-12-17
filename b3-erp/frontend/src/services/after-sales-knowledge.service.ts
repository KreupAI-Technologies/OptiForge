/**
 * After-sales knowledge base: articles, FAQs, product manuals and
 * troubleshooting guides, with authoring, publish / withdraw and per-user
 * "was this helpful?" votes. Backed by the NestJS after-sales module.
 */
import apiClient from '@/lib/api-client';
import { AttachmentsService } from './attachments.service';

export const MANUAL_ATTACHMENT_TYPE = 'after-sales-manual';

export const ARTICLE_CATEGORIES = [
  'Manual',
  'FAQ',
  'Troubleshooting',
  'Repair Guide',
  'Technical Specification',
] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

export interface KbArticle {
  id: string;
  title: string;
  content: string;
  summary: string | null;
  category: ArticleCategory;
  tags: string[] | null;
  productModel: string | null;
  author: string | null;
  viewCount: number;
  status: 'draft' | 'published';
  featured: boolean;
  helpful: number;
  unhelpful: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KbArticleInput {
  title: string;
  content: string;
  summary?: string;
  category?: ArticleCategory;
  tags?: string[];
  productModel?: string;
  featured?: boolean;
  status?: 'draft' | 'published';
}

export interface KbFaq {
  id: string;
  question: string;
  answer: string;
  category: string;
  helpful: number;
  unhelpful: number;
  views: number;
  featured: boolean;
  status: 'active' | 'inactive';
  author: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KbFaqInput {
  question: string;
  answer: string;
  category?: string;
  featured?: boolean;
  status?: 'active' | 'inactive';
}

export interface KbManual {
  id: string;
  title: string;
  productModel: string | null;
  description: string | null;
  category: string;
  author: string | null;
  datePublished: string | null;
  fileSize: string | null;
  format: string;
  downloads: number;
  rating: number | string;
  views: number;
  language: string;
  pages: number;
  versions: number;
  featured: boolean;
  attachmentId: string | null;
  fileName: string | null;
  createdAt: string;
}

export interface KbManualInput {
  title: string;
  productModel?: string;
  description?: string;
  category?: string;
  language?: string;
  pages?: number;
  featured?: boolean;
  attachmentId?: string;
}

export interface KbGuide {
  id: string;
  title: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedTime: string | null;
  timeEstimateMinutes: number | null;
  symptom: string | null;
  symptoms: string[] | null;
  causes: string[] | null;
  steps: string[] | null;
  relatedProducts: string[] | null;
  requiresService: boolean;
  views: number;
  helpful: number;
  unhelpful: number;
  successRate: number | string;
  status: 'draft' | 'published';
  createdAt: string;
  updatedAt: string;
}

export interface KbGuideInput {
  title: string;
  category?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  timeEstimateMinutes?: number;
  symptoms: string[];
  causes?: string[];
  steps: string[];
  relatedProducts?: string[];
  requiresService?: boolean;
  status?: 'draft' | 'published';
}

export interface VoteResult {
  itemId: string;
  helpful: number;
  unhelpful: number;
  myVote: boolean;
  successRate?: number;
}

/** Best message from an API error (Nest validation arrays included). */
export function apiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  const data = (err as any)?.response?.data;
  const msg = data?.message;
  if (Array.isArray(msg)) return msg.join('; ');
  if (typeof msg === 'string' && msg) return msg;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const ARTICLES = '/after-sales/knowledge';
const FAQS = '/after-sales-service/knowledge-faqs';
const MANUALS = '/after-sales-service/knowledge-manuals';
const GUIDES = '/after-sales/troubleshooting';

const get = async <T>(url: string, params?: Record<string, unknown>) =>
  (await apiClient.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: unknown) => (await apiClient.post<T>(url, body ?? {})).data;
const put = async <T>(url: string, body: unknown) => (await apiClient.put<T>(url, body)).data;
const del = async <T>(url: string) => (await apiClient.delete<T>(url)).data;

export const AfterSalesKnowledgeService = {
  // Articles
  listArticles: (filters?: { status?: string; category?: string; search?: string }) =>
    get<KbArticle[]>(ARTICLES, filters),
  readArticle: (id: string) => get<KbArticle>(`${ARTICLES}/${id}`),
  createArticle: (body: KbArticleInput) => post<KbArticle>(ARTICLES, body),
  updateArticle: (id: string, body: Partial<Omit<KbArticleInput, 'status'>>) =>
    put<KbArticle>(`${ARTICLES}/${id}`, body),
  publishArticle: (id: string) => post<KbArticle>(`${ARTICLES}/${id}/publish`),
  unpublishArticle: (id: string) => post<KbArticle>(`${ARTICLES}/${id}/unpublish`),
  archiveArticle: (id: string) => del<{ id: string }>(`${ARTICLES}/${id}`),
  voteArticle: (id: string, helpful: boolean) => post<VoteResult>(`${ARTICLES}/${id}/vote`, { helpful }),
  myArticleVotes: () => get<Record<string, boolean>>(`${ARTICLES}/my-votes`),

  // FAQs
  listFaqs: (filters?: { status?: string; category?: string; search?: string }) =>
    get<KbFaq[]>(FAQS, filters),
  createFaq: (body: KbFaqInput) => post<KbFaq>(FAQS, body),
  updateFaq: (id: string, body: Partial<Omit<KbFaqInput, 'status'>>) => put<KbFaq>(`${FAQS}/${id}`, body),
  publishFaq: (id: string) => post<KbFaq>(`${FAQS}/${id}/publish`),
  unpublishFaq: (id: string) => post<KbFaq>(`${FAQS}/${id}/unpublish`),
  archiveFaq: (id: string) => del<{ id: string }>(`${FAQS}/${id}`),
  viewFaq: (id: string) => post<KbFaq>(`${FAQS}/${id}/view`),
  voteFaq: (id: string, helpful: boolean) => post<VoteResult>(`${FAQS}/${id}/vote`, { helpful }),
  myFaqVotes: () => get<Record<string, boolean>>(`${FAQS}/my-votes`),

  // Manuals
  listManuals: (filters?: { category?: string; format?: string; search?: string }) =>
    get<KbManual[]>(MANUALS, filters),
  /** Uploads the file to the attachments store, then creates the manual pointing at it. */
  async uploadManual(file: File, body: Omit<KbManualInput, 'attachmentId'>): Promise<KbManual> {
    const attachment = await AttachmentsService.upload(file, MANUAL_ATTACHMENT_TYPE, 'pending');
    return post<KbManual>(MANUALS, { ...body, attachmentId: attachment.id });
  },
  async replaceManualFile(id: string, file: File): Promise<KbManual> {
    const attachment = await AttachmentsService.upload(file, MANUAL_ATTACHMENT_TYPE, id);
    return put<KbManual>(`${MANUALS}/${id}`, { attachmentId: attachment.id });
  },
  updateManual: (id: string, body: Partial<Omit<KbManualInput, 'attachmentId'>>) =>
    put<KbManual>(`${MANUALS}/${id}`, body),
  deleteManual: (id: string) => del<{ id: string }>(`${MANUALS}/${id}`),
  /** Counts the download and saves the stored file. */
  async downloadManual(id: string): Promise<{ downloads: number }> {
    const target = await post<{ attachmentId: string; fileName: string | null; downloads: number }>(
      `${MANUALS}/${id}/download`,
    );
    const file = await apiClient.get<Blob>(`/attachments/${target.attachmentId}/download`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(file.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = target.fileName || 'manual';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { downloads: target.downloads };
  },

  // Troubleshooting guides
  listGuides: (filters?: { status?: string; category?: string; search?: string }) =>
    get<KbGuide[]>(GUIDES, filters),
  createGuide: (body: KbGuideInput) => post<KbGuide>(GUIDES, body),
  updateGuide: (id: string, body: KbGuideInput) => put<KbGuide>(`${GUIDES}/${id}`, body),
  archiveGuide: (id: string) => del<{ id: string }>(`${GUIDES}/${id}`),
  viewGuide: (id: string) => post<KbGuide>(`${GUIDES}/${id}/view`),
  voteGuide: (id: string, helpful: boolean) => post<VoteResult>(`${GUIDES}/${id}/vote`, { helpful }),
  myGuideVotes: () => get<Record<string, boolean>>(`${GUIDES}/my-votes`),
};
