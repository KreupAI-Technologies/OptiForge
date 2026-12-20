import { projectManagementService } from '@/services/ProjectManagementService';

/** Fields the server owns; an exported template leaves them out. */
const SYSTEM_FIELDS = ['id', 'companyId', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'usageCount'];

export function portableTemplate(row: unknown): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries((row ?? {}) as Record<string, unknown>).filter(([k]) => !SYSTEM_FIELDS.includes(k)),
  );
}

/** Downloads templates as JSON that importTemplatesJson can read back. */
export function exportTemplatesJson(rows: unknown[], filename = 'project-templates.json'): void {
  const blob = new Blob([JSON.stringify(rows.map(portableTemplate), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Parses an exported JSON file (one template or a list). Throws on bad input. */
export function parseTemplatesJson(text: string): Record<string, unknown>[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON (export templates as JSON to get one)');
  }
  const rows = (Array.isArray(parsed) ? parsed : [parsed]).filter(
    (r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r),
  );
  if (!rows.length) throw new Error('No templates found in the file');
  return rows.map(portableTemplate);
}

/** Creates each template in the file; throws when any was rejected. */
export async function importTemplatesJson(file: File): Promise<number> {
  const rows = parseTemplatesJson(await file.text());
  let failed = 0;
  for (const row of rows) {
    const created = await projectManagementService.createPmTemplate(row as any);
    if (!created) failed += 1;
  }
  if (failed) throw new Error(`${rows.length - failed} of ${rows.length} templates imported; ${failed} were rejected`);
  return rows.length;
}
