/** Helpers on original values that several rules share. */
import { isBlankText } from './text';
import type { Value } from './types';

/**
 * The text of an original value as shown: text as stored, a number or date as displayed, a boolean as `TRUE` or
 * `FALSE`, an error as its code, a blank as empty text.
 */
export function displayText(value: Value): string {
  switch (value.type) {
    case 'blank':
      return '';
    case 'text':
      return value.text;
    case 'number':
    case 'date':
      return value.display;
    case 'boolean':
      return value.boolean ? 'TRUE' : 'FALSE';
    case 'error':
      return value.error;
  }
}

/** The date part of a date cell as `dd/mm/yyyy` (the displayed key ignores the time, SPEC §6.2). */
export function datePartText(value: Extract<Value, { type: 'date' }>): string {
  const [year, month, day] = value.date.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * True when a cell is empty for the purpose of skipping empty rows (SPEC §3): an empty cell, a formula without a
 * cached value, or text holding only spaces.
 */
export function isEmptyCell(value: Value): boolean {
  return value.type === 'blank' || (value.type === 'text' && isBlankText(value.text));
}
