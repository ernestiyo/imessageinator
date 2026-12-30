import type { Project } from '../model/types';
import type { SlideshowProject } from '../slides/types';

const slugOf = (text: string, fallback: string): string =>
  text.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase() || fallback;

const two = (n: number) => String(n).padStart(2, '0');
const stampOf = (now: Date): string => `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;

export function fileName(project: Project, extension: string, now = new Date()): string {
  const contact = project.group.on ? project.group.name : project.participants[0]?.name ?? '';
  return `imessage-${slugOf(contact, 'chat')}-${stampOf(now)}.${extension}`;
}

/** Named after the first words of the first cover. `part` says which slide it is, for a single picture. */
export function slideshowFileName(project: SlideshowProject, extension: string, part = '', now = new Date()): string {
  const words = (project.covers[0]?.text ?? '').replace(/['’]/g, '').split(/\s+/).filter(Boolean).slice(0, 6).join(' ').slice(0, 60);
  return `slideshow-${slugOf(words, 'untitled')}-${part ? `${part}-` : ''}${stampOf(now)}.${extension}`;
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
