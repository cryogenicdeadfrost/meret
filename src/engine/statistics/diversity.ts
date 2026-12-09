/**
 * Normalize positive finite weights without overflowing their sum.
 * Scaling by the largest weight preserves every probability and avoids
 * turning a perfectly ordinary distribution into NaN because the inputs
 * happen to be large. Floating point: still finding new ways to humble us.
 */
function probabilities(weights: readonly number[]): number[] {
  const valid = weights.filter((weight) => Number.isFinite(weight) && weight > 0);
  if (valid.length === 0) return [];

  const scale = Math.max(...valid);
  const scaled = valid.map((weight) => weight / scale);
  const total = scaled.reduce((sum, weight) => sum + weight, 0);

  return scaled.map((weight) => weight / total);
}

/**
 * Shannon entropy in nats: H(X) = -sum(p_i * ln(p_i)).
 * Invalid, negative, and zero weights are ignored.
 */
export function shannonEntropy(weights: readonly number[]): number {
  return probabilities(weights).reduce((entropy, probability) => {
    return entropy - probability * Math.log(probability);
  }, 0);
}

/**
 * Simpson concentration: sum(p_i^2), in [0, 1].
 * This is concentration, not the complementary Gini-Simpson diversity index.
 */
export function simpsonConcentration(weights: readonly number[]): number {
  return probabilities(weights).reduce((sum, probability) => sum + probability ** 2, 0);
}
