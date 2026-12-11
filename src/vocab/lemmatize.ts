import lemmatizer from 'wink-lemmatizer';

const OVERRIDES: Record<string, string> = {
  leaky: 'leaky',
  mean: 'mean',
  pooling: 'pool',
  embeddings: 'embedding',
  weights: 'weight',
  gradients: 'gradient',
  layers: 'layer',
  tokens: 'token',
  models: 'model',
  features: 'feature',
  values: 'value',
};

export function lemmatize(word: string): string {
  const lower = word.toLowerCase();
  if (OVERRIDES[lower]) return OVERRIDES[lower];

  const verb = lemmatizer.verb(lower);
  const noun = lemmatizer.noun(verb);
  return lemmatizer.adjective(noun) || lower;
}
