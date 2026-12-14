import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type IntentArtifact = typeof import('./intent-model.json');

function loadModel(): IntentArtifact | null {
  try {
    const model = JSON.parse(
      readFileSync(join(__dirname, 'intent-model.json'), 'utf8'),
    ) as IntentArtifact;
    const size = model.idf.length;
    if (
      model.version !== 'btim-1' ||
      model.normalizer !== 'nfkc-vi-fold' ||
      size === 0 ||
      model.labels.length < 2 ||
      model.coef.length !== model.labels.length ||
      model.intercept.length !== model.labels.length ||
      !Number.isFinite(model.minConfidence) ||
      model.minConfidence <= 0 ||
      model.minConfidence >= 1 ||
      model.idf.some((value) => !Number.isFinite(value) || value <= 0) ||
      model.intercept.some((value) => !Number.isFinite(value)) ||
      model.coef.some(
        (row) =>
          row.length !== size || row.some((value) => !Number.isFinite(value)),
      ) ||
      Object.values(model.vocabulary).some(
        (index) => !Number.isInteger(index) || index < 0 || index >= size,
      )
    )
      return null;
    return model;
  } catch {
    return null;
  }
}

const weights = loadModel();

export function fold(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/đ/g, 'd');
}

const vocabulary = new Map(Object.entries(weights?.vocabulary ?? {}));

export function intentProbabilities(text: string): number[] {
  const model = weights;
  if (!model) return [];
  const chars = [...` ${fold(text)} `];
  const counts = new Map<number, number>();
  for (let n = 2; n <= 5; n++) {
    for (let i = 0; i + n <= chars.length; i++) {
      const index = vocabulary.get(chars.slice(i, i + n).join(''));
      if (index !== undefined) counts.set(index, (counts.get(index) ?? 0) + 1);
    }
  }
  if (!counts.size || !text.trim()) return [];
  const features = [...counts].map(([index, count]) => ({
    index,
    value: (1 + Math.log(count)) * model.idf[index],
  }));
  const length = Math.hypot(...features.map(({ value }) => value));
  const logits = model.coef.map((coef, i) =>
    features.reduce(
      (sum, { index, value }) => sum + (coef[index] * value) / length,
      model.intercept[i],
    ),
  );
  const peak = Math.max(...logits);
  const exponents = logits.map((value) => Math.exp(value - peak));
  const total = exponents.reduce((sum, value) => sum + value, 0);
  return exponents.map((value) => value / total);
}

export function predictIntent(text: string) {
  const probabilities = intentProbabilities(text);
  const confidence = probabilities.length ? Math.max(...probabilities) : 0;
  return {
    label:
      weights && confidence >= weights.minConfidence
        ? weights.labels[probabilities.indexOf(confidence)]
        : 'AMBIGUOUS',
    confidence,
  };
}
