/**
 * Excel serial numbers from 'yyyy-mm-dd' / 'yyyy-mm-ddThh:mm', by integer
 * arithmetic on year/month/day. No Date object is used (global constraint:
 * calendar dates are never held in JS Date).
 */

/** Days since 1970-01-01 in the proleptic Gregorian calendar (Hinnant's algorithm). */
function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

export function excelSerial(date: string, date1904: boolean): number {
  const match = DATE_RE.exec(date);
  if (!match) throw new Error(`excelSerial: expected yyyy-mm-dd or yyyy-mm-ddThh:mm, got "${date}"`);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const days = daysFromCivil(y, m, d);
  let serial: number;
  if (date1904) {
    serial = days - daysFromCivil(1904, 1, 1);
  } else {
    // Excel's 1900 system treats 1900 as a leap year: serial 60 is the fictitious
    // 1900-02-29, so dates from 1900-03-01 are days since 1899-12-30.
    const beforeMarch1900 = days < daysFromCivil(1900, 3, 1);
    serial = days - daysFromCivil(1899, 12, beforeMarch1900 ? 31 : 30);
  }
  if (match[4] === undefined) return serial;
  return serial + (Number(match[4]) * 60 + Number(match[5])) / 1440;
}
