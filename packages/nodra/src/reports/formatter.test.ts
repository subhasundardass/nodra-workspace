import { describe, expect, it } from 'vitest';
import { formatColumnValue, formatRow, formatRows } from './formatter';
import type { ReportColumn } from './types';

describe('report column formatting', () => {
  it('formats currency using the configured ISO currency code', () => {
    expect(
      formatColumnValue(1250, {
        fieldname: 'amount',
        label: 'Amount',
        fieldtype: 'Currency',
        currency: 'INR',
      }),
    ).toBe(' $1,250.00'.replace(' $', '₹'));
  });

  it('keeps USD as the default for existing report definitions', () => {
    expect(
      formatColumnValue(1250, {
        fieldname: 'amount',
        label: 'Amount',
        fieldtype: 'Currency',
      }),
    ).toBe('$1,250.00');
  });

  it('uses the column currency when formatting rows', () => {
    const columns: ReportColumn[] = [
      { fieldname: 'amount', label: 'Amount', fieldtype: 'Currency', currency: 'INR' },
    ];

    expect(formatRow({ amount: 1250 }, columns)).toEqual({ amount: '₹1,250.00' });
    expect(formatRows([{ amount: 1250 }], columns)).toEqual([
      { amount: '₹1,250.00' },
    ]);
  });

  it('returns an empty string for null values', () => {
    expect(
      formatColumnValue(null, {
        fieldname: 'amount',
        label: 'Amount',
        fieldtype: 'Currency',
        currency: 'INR',
      }),
    ).toBe('');
  });
});
