/** The status screens' words for a pipeline stage configuration of the API. */
export interface StatusForm {
  name: string;
  category: string;
  type: string;
  color: string;
  description: string;
  order: string;
  isActive: boolean;
}

/** pipelineType 'sales' is the opportunity pipeline; the other types name their record kind. */
export const toCategory = (pipelineType?: string | null): string =>
  !pipelineType || pipelineType === 'sales' ? 'opportunity' : pipelineType;

export const toStageConfig = (form: StatusForm) => ({
  name: form.name.trim(),
  pipelineType: form.category === 'opportunity' ? 'sales' : form.category,
  color: form.color,
  description: form.description || null,
  isWon: form.type === 'won',
  isLost: form.type === 'lost',
  active: form.isActive,
  ...(form.order === '' ? {} : { orderIndex: Number(form.order) }),
});

export const fromStageConfig = (r: any): StatusForm => ({
  name: r.name ?? '',
  category: toCategory(r.pipelineType),
  type: r.isWon ? 'won' : r.isLost ? 'lost' : 'open',
  color: r.color ?? '#3B82F6',
  description: r.description ?? '',
  order: r.orderIndex == null ? '' : String(r.orderIndex),
  isActive: r.active ?? true,
});
