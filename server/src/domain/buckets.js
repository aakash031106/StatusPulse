const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toUtcDayStart(date = new Date()) {
  const d = new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function toUtcDateKey(date = new Date()) {
  return toUtcDayStart(date).toISOString().slice(0, 10);
}

export function buildUtcDayRange(days, now = new Date()) {
  const endDay = toUtcDayStart(now);
  const startDay = new Date(endDay.getTime() - (days - 1) * MS_PER_DAY);
  const keys = [];
  for (let i = 0; i < days; i += 1) {
    keys.push(toUtcDateKey(new Date(startDay.getTime() + i * MS_PER_DAY)));
  }
  return {
    startDate: startDay,
    endDate: new Date(endDay.getTime() + MS_PER_DAY - 1),
    keys,
  };
}

export function getPeriodStart(period, now = new Date()) {
  const msNow = now.getTime();
  switch (period) {
    case '24h':
      return new Date(msNow - 24 * 60 * 60 * 1000);
    case '7d':
      return new Date(msNow - 7 * MS_PER_DAY);
    case '30d':
      return new Date(msNow - 30 * MS_PER_DAY);
    case '90d':
      return new Date(msNow - 90 * MS_PER_DAY);
    default:
      return new Date(msNow - 24 * 60 * 60 * 1000);
  }
}
