export function calculateUptimePercentage(okChecks, totalChecks) {
  if (!totalChecks || totalChecks <= 0) {
    return null;
  }
  const clampedOk = Math.max(0, Math.min(okChecks, totalChecks));
  return Number(((clampedOk / totalChecks) * 100).toFixed(2));
}

export function calculateAverageLatency(latencySumMs, okChecks) {
  if (!okChecks || okChecks <= 0) {
    return null;
  }
  return Math.round(latencySumMs / okChecks);
}
