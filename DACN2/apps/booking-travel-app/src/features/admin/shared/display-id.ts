/** Keep isolated fixture IDs stable for API routes while showing a short reference in the UI. */
export function displayId(id: string | null | undefined): string {
  if (!id) return '—';
  if (!id.startsWith('demo-personas-v1-') && !id.startsWith('demopersona')) return id;
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `#${(hash >>> 0).toString(36).toUpperCase().padStart(7, '0')}`;
}
