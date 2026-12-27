'use client';

import { useId } from 'react';
import { Paperclip, X } from 'lucide-react';
import { AttachmentsService } from '@/services/attachments.service';

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
}

/** Files picked on a form for a record that does not exist yet; send them with uploadAll once it is saved. */
export function AttachmentPicker({ files, onChange }: Props) {
  const id = useId();
  return (
    <div>
      <label
        htmlFor={id}
        className="block cursor-pointer rounded-lg border-2 border-dashed border-gray-300 p-3 text-center hover:border-blue-500"
      >
        <Paperclip className="mx-auto mb-2 h-5 w-5 text-gray-400" />
        <span className="block text-sm text-gray-600">Choose files</span>
        <span className="block text-xs text-gray-500">They are stored when you save.</span>
      </label>
      <input
        id={id}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          onChange([...files, ...Array.from(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {files.map((file, index) => (
        <div
          key={`${file.name}-${index}`}
          className="mt-2 flex items-center justify-between rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
        >
          <span className="truncate text-gray-900">
            {file.name} <span className="text-xs text-gray-500">{Math.max(1, Math.round(file.size / 1024))} KB</span>
          </span>
          <button
            type="button"
            aria-label={`Remove ${file.name}`}
            onClick={() => onChange(files.filter((_, i) => i !== index))}
            className="text-red-600 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

/** Stores the files against the record; returns the names of those the server refused. */
export async function uploadAll(files: File[], entityType: string, entityId: string): Promise<string[]> {
  const refused: string[] = [];
  for (const file of files) {
    try {
      await AttachmentsService.upload(file, entityType, entityId);
    } catch {
      refused.push(file.name);
    }
  }
  return refused;
}
