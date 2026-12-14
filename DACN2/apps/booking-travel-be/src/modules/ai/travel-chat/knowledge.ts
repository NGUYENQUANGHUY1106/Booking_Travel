import { createHash } from 'node:crypto';
import { fold } from './intent';
import rows from './knowledge-seed.json';

export const knowledge = rows.map((row) => ({
  ...row,
  contentHash: createHash('sha256').update(row.body).digest('hex'),
}));
export type Knowledge = (typeof knowledge)[number];
const stop = new Set(
  'toi minh muon biet gi sao o co can nen den cho cua voi duoc khong xin hay noi the nao gia bao'.split(
    ' ',
  ),
);
const words = (value: string) =>
  fold(value)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !stop.has(word));

export function retrieve(
  query: string,
  destination?: string,
  category?: string,
  documents = knowledge,
) {
  const terms = new Set(words(query));
  if (!terms.size) return [];
  return documents
    .filter(
      (item) =>
        item.visibility === 'public' &&
        (!destination || item.destination === destination) &&
        (!category || item.category === category),
    )
    .map((item) => {
      const title = new Set(words(item.title));
      const body = new Set(words(item.body));
      const score = [...terms].reduce(
        (total, term) => total + (title.has(term) ? 3 : body.has(term) ? 1 : 0),
        0,
      );
      return { item, score };
    })
    .filter(({ score }) => score >= 3)
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, 5)
    .map(({ item }) => item);
}
