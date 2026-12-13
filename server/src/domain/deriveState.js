export function deriveMonitorState({
  ok,
  previousConsecutiveFailures = 0,
  previousConsecutiveSuccesses = 0,
  failureThreshold = 3,
  recoveryThreshold = 2,
  hasActiveIncident = false,
  intervalSec = 60,
  checkedAt = new Date(),
}) {
  const nextCheckAt = new Date(checkedAt.getTime() + intervalSec * 1000);

  if (ok) {
    const consecutiveSuccesses = previousConsecutiveSuccesses + 1;
    const consecutiveFailures = 0;
    const shouldResolveIncident = hasActiveIncident && consecutiveSuccesses >= recoveryThreshold;
    const lastStatus =
      hasActiveIncident && !shouldResolveIncident ? 'degraded' : 'operational';

    return {
      consecutiveFailures,
      consecutiveSuccesses,
      lastStatus,
      shouldOpenIncident: false,
      shouldResolveIncident,
      nextCheckAt,
    };
  }

  const consecutiveFailures = previousConsecutiveFailures + 1;
  const consecutiveSuccesses = 0;
  const shouldOpenIncident = !hasActiveIncident && consecutiveFailures >= failureThreshold;
  const lastStatus =
    hasActiveIncident || shouldOpenIncident || consecutiveFailures >= failureThreshold
      ? 'down'
      : 'degraded';

  return {
    consecutiveFailures,
    consecutiveSuccesses,
    lastStatus,
    shouldOpenIncident,
    shouldResolveIncident: false,
    nextCheckAt,
  };
}
