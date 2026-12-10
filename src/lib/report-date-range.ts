const BUSINESS_TIME_ZONE = "America/Port-au-Prince";

function calendarDate(value: string): { year: number; month: number; day: number } {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) throw new Error("INVALID_DATE");
  const [year, month, day] = value.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error("INVALID_DATE");
  }
  return { year, month, day };
}

function addCalendarDay(value: string): string {
  const { year, month, day } = calendarDate(value);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

function localMidnightToUtc(value: string): Date {
  const { year, month, day } = calendarDate(value);
  const targetAsUtc = Date.UTC(year, month - 1, day);
  let candidate = targetAsUtc;

  // Resolve the UTC instant whose wall-clock representation is midnight in Haiti.
  // Iteration also accounts for offset changes without assuming a fixed UTC offset.
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(candidate)).map((part) => [part.type, part.value]),
    );
    const representedAsUtc = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second),
    );
    const adjustment = targetAsUtc - representedAsUtc;
    if (adjustment === 0) break;
    candidate += adjustment;
  }

  return new Date(candidate);
}

/**
 * Converts inclusive calendar dates selected in the administration UI into
 * a half-open UTC interval [from, to), using the Haiti business timezone.
 */
export function parseReportDateRange(fromValue: string | null, toValue: string | null) {
  const from = fromValue ? localMidnightToUtc(fromValue) : null;
  const to = toValue ? localMidnightToUtc(addCalendarDay(toValue)) : null;

  if (from && to && from >= to) throw new Error("INVALID_DATE_RANGE");
  return { from, to };
}
