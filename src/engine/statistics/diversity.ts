/**
 * Shannon entropy in nats. Invalid and non-positive weights are ignored.
 *
 * H(X) = -sum(p_i * ln(p_i))
 */
export function shannonEntropy(weights: readonly number[]): number {
  const valid = weights.filter((weight) => Number.isFinite(weight) && weight > 0);
  const total = valid.reduce((sum, weight) => sum + weight, 0);
  if (total === 0 || !Number.isFinite(total)) return 0;

  return valid.reduce((entropy, weight) => {
    const probability = weight / total;
    return entropy - probability * Math.log(probability);
  }, 0);
}

/**
 * Simpson concentration (sum of squared category shares), in [0, 1].
 * This is concentration, not the complementary Gini-Simpson diversity index.
 */
export function simpsonConcentration(weights: readonly number[]): number {
  const valid = weights.filter((weight) => Number.isFinite(weight) && weight > 0);
  const total = valid.reduce((sum, weight) => sum + weight, 0);
  if (total === 0 || !Number.isFinite(total)) return 0;

  return valid.reduce((sum, weight) => sum + (weight / total) ** 2, 0);
}
