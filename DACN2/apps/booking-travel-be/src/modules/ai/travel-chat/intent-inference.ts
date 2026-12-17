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

// Pure inference, shared by the server and the Expo bundle. Keep Node I/O in intent.ts.
type IntentWeights = {
  vocabulary: Record<string, number>;
  idf: number[];
  coef: number[][];
  intercept: number[];
  labels: string[];
  minConfidence: number;
};

export function createIntentClassifier(weights: IntentWeights | null) {
  const vocabulary = new Map(Object.entries(weights?.vocabulary ?? {}));

  function intentProbabilities(text: string): number[] {
    const model = weights;
    if (!model) return [];
    const chars = [...` ${fold(text)} `];
    const counts = new Map<number, number>();
    for (let n = 2; n <= 5; n++) {
      for (let i = 0; i + n <= chars.length; i++) {
        const index = vocabulary.get(chars.slice(i, i + n).join(''));
        if (index !== undefined)
          counts.set(index, (counts.get(index) ?? 0) + 1);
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

  function predictIntent(text: string) {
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

  return { fold, intentProbabilities, predictIntent };
}
