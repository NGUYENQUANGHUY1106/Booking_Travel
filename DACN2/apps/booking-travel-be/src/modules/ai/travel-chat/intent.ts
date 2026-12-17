import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createIntentClassifier } from './intent-inference';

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

export const { fold, intentProbabilities, predictIntent } =
  createIntentClassifier(loadModel());
