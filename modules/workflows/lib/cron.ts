import { CronExpressionParser } from "cron-parser";

export function computeNextRunAt(
  cronExpression: string,
  timezone = "Asia/Kolkata",
  fromDate = new Date()
): Date {
  const interval = CronExpressionParser.parse(cronExpression, {
    tz: timezone,
    currentDate: fromDate,
  });
  return interval.next().toDate();
}

export function isValidCronAndTimezone(
  cronExpression: string,
  timezone: string
): { valid: true; nextRunAt: Date } | { valid: false; error: string } {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
  } catch {
    return { valid: false, error: `Invalid timezone "${timezone}".` };
  }

  try {
    const nextRunAt = computeNextRunAt(cronExpression, timezone);
    return { valid: true, nextRunAt };
  } catch (error) {
    return {
      valid: false,
      error:
        error instanceof Error
          ? error.message
          : `Invalid cron expression "${cronExpression}".`,
    };
  }
}
