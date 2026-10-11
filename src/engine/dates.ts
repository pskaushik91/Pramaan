/**
 * Dates (SPEC §8.3, §11). Dates are calendar dates (year, month, day) or day numbers, worked out from Excel serial
 * numbers and the workbook's 1904 flag by integer arithmetic. JavaScript `Date` is never used for calendar dates,
 * and text is read as a date only by the rules below: day first, four-digit years.
 */
import { cleanText } from './text';

export interface CalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

/** Days since 1970-01-01 in the proleptic Gregorian calendar (H. Hinnant's days_from_civil). */
export function dayNumber({ year, month, day }: CalendarDate): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const shiftedMonth = (month + 9) % 12; // March = 0
  const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** The calendar date of a day number (H. Hinnant's civil_from_days). */
export function fromDayNumber(days: number): CalendarDate {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
  const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
  return { year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isValidDate({ year, month, day }: CalendarDate): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const max = month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1]!;
  return day <= max;
}

const DAY_1904_EPOCH = dayNumber({ year: 1904, month: 1, day: 1 }); // serial 0 in the 1904 system
const DAY_1900_EPOCH = dayNumber({ year: 1899, month: 12, day: 31 }); // serial 0 in the 1900 system (serials < 60)
const DAY_1900_EPOCH_AFTER_LEAP_BUG = dayNumber({ year: 1899, month: 12, day: 30 }); // for serials >= 61

/**
 * The calendar date of an Excel serial number; any time part is ignored. In the 1900 system Excel counts the
 * non-existent 29 February 1900 as serial 60, which is kept as that (invalid) date so no other date shifts.
 */
export function serialToDate(serial: number, date1904: boolean): CalendarDate {
  const whole = Math.floor(serial);
  if (date1904) return fromDayNumber(DAY_1904_EPOCH + whole);
  if (whole === 60) return { year: 1900, month: 2, day: 29 };
  return fromDayNumber((whole < 60 ? DAY_1900_EPOCH : DAY_1900_EPOCH_AFTER_LEAP_BUG) + whole);
}

/** The Excel serial number of a calendar date (the inverse of serialToDate for whole serials). */
export function dateToSerial(date: CalendarDate, date1904: boolean): number {
  const days = dayNumber(date);
  if (date1904) return days - DAY_1904_EPOCH;
  if (date.year === 1900 && date.month === 2 && date.day === 29) return 60;
  const serial = days - DAY_1900_EPOCH;
  return serial < 60 ? serial : days - DAY_1900_EPOCH_AFTER_LEAP_BUG;
}

/** The time part of a serial as `hh:mm`, or undefined when it has none. Seconds are dropped. */
export function serialTime(serial: number): string | undefined {
  const seconds = Math.round((serial - Math.floor(serial)) * 86400);
  if (seconds === 0 || seconds >= 86400) return undefined;
  const minutes = Math.floor(seconds / 60);
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** `dd/mm/yyyy`, the form dates take in keys and on screen (SPEC §6.1, §6.2). */
export function formatDate({ year, month, day }: CalendarDate): string {
  return `${pad2(day)}/${pad2(month)}/${String(year).padStart(4, '0')}`;
}

/** `yyyy-mm-dd`. */
export function isoDate({ year, month, day }: CalendarDate): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** An optional time after the date: `14:30`, `14:30:00`, `2:30 PM`, `T14:30:00.000Z`. It is ignored. */
const TIME = String.raw`(?:(?: +|T)(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?: ?([AaPp][Mm]))?(?:Z|[+-]\d{2}:?\d{2})?)?`;
const DAY_MONTH_YEAR = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{4})${TIME}$`);
const ISO = new RegExp(String.raw`^(\d{4})-(\d{2})-(\d{2})${TIME}$`);
const DAY_MONTH_NAME_YEAR = new RegExp(String.raw`^(\d{1,2})-([A-Za-z]{3})-(\d{4})${TIME}$`);

function validTime(hours?: string, minutes?: string, seconds?: string, meridiem?: string): boolean {
  if (hours === undefined) return true;
  const h = Number(hours);
  if (meridiem !== undefined ? h < 1 || h > 12 : h > 23) return false;
  return Number(minutes) <= 59 && (seconds === undefined || Number(seconds) <= 59);
}

/**
 * Reads text as a date under SPEC §8.3, or returns null. The formats are `d/m/yyyy` (always day first), ISO
 * `yyyy-mm-dd` and `d-mmm-yyyy` with an English month abbreviation in any case, each optionally followed by a time,
 * which is ignored. Text naming a date that doesn't exist, such as `31/02/2027`, is not date-like.
 */
export function parseDateText(text: string): CalendarDate | null {
  const cleaned = cleanText(text);
  let date: CalendarDate | null = null;
  let time: (string | undefined)[] = [];
  let match = DAY_MONTH_YEAR.exec(cleaned);
  if (match) {
    date = { day: Number(match[1]), month: Number(match[2]), year: Number(match[3]) };
    time = match.slice(4);
  } else if ((match = ISO.exec(cleaned))) {
    date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
    time = match.slice(4);
  } else if ((match = DAY_MONTH_NAME_YEAR.exec(cleaned))) {
    const month = MONTHS.indexOf(match[2]!.toLowerCase()) + 1;
    if (month === 0) return null;
    date = { day: Number(match[1]), month, year: Number(match[3]) };
    time = match.slice(4);
  }
  if (!date || !isValidDate(date) || !validTime(time[0], time[1], time[2], time[3])) return null;
  return date;
}
