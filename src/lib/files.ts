import { FILE_FORMATS, MAX_FILE_SIZE_MB } from '@docchase/shared';
import { toast } from 'sonner';
import { api, type Params } from './api';
import { bytes } from './format';

/** Extensions with their MIME types, so file pickers and drop zones offer only what the API accepts. */
const MIME: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

/** The react-dropzone `accept` map for a list of extensions. */
export const acceptFor = (formats: readonly string[] = FILE_FORMATS): Record<string, string[]> => {
  const map: Record<string, string[]> = {};
  for (const f of formats) { const type = MIME[f] ?? 'application/octet-stream'; (map[type] ??= []).push(`.${f}`); }
  return map;
};

/**
 * Checks a file before it is sent, so an obvious mistake fails at once instead of after a long upload.
 * The API checks every file again, including its real content: this is for feedback, not security.
 */
export const checkFile = (file: File, rules: { formats?: readonly string[]; maxMb?: number } = {}): string | null => {
  const formats = rules.formats ?? FILE_FORMATS; const maxMb = Math.min(rules.maxMb ?? MAX_FILE_SIZE_MB, MAX_FILE_SIZE_MB);
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (!formats.includes(ext)) return `${file.name} is not an accepted file type. Use ${formats.map((f) => f.toUpperCase()).join(', ')}.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > maxMb * 1048576) return `${file.name} is ${bytes(file.size)}. The limit is ${maxMb} MB.`;
  return null;
};

/** An upload worth trying again: the connection dropped, or the server was briefly unavailable. */
export const canRetry = (e: unknown): boolean => { const s = (e as { status?: number }).status; return s === 0 || s === 408 || s === 429 || (s !== undefined && s >= 500); };

/** Downloads a protected file, showing progress and any failure, since a download started from a menu has nowhere else to report it. */
export const saveFile = (path: string, options: { params?: Params; body?: unknown; fallbackName?: string } = {}): Promise<void> => {
  const id = toast.loading('Preparing download…');
  return api.download(path, options).then(
    () => { toast.dismiss(id); },
    (e: Error) => { toast.error(e.message, { id }); },
  );
};
