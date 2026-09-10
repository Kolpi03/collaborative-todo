import { describe, expect, it } from 'vitest';
import { describeDueDate, formatBytes, humanize, initials, toQueryString } from '@/lib/utils';

describe('humanize', () => {
  it('turns an enum into readable text', () => {
    expect(humanize('IN_PROGRESS')).toBe('In progress');
    expect(humanize('URGENT')).toBe('Urgent');
  });
});

describe('initials', () => {
  it('takes the first letter of the first two words', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('Priya')).toBe('P');
    expect(initials('Jean Claude Van Damme')).toBe('JC');
  });
});

describe('describeDueDate', () => {
  it('reports no due date', () => {
    expect(describeDueDate(null)).toEqual({ label: 'No due date', overdue: false, soon: false });
  });

  it('flags a past date as overdue', () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    expect(describeDueDate(yesterday).overdue).toBe(true);
  });

  it('flags today as soon but not overdue', () => {
    const later = new Date();
    later.setHours(23, 30, 0, 0);
    const result = describeDueDate(later.toISOString());
    expect(result.soon).toBe(true);
    expect(result.overdue).toBe(false);
    expect(result.label).toBe('Due today');
  });

  it('does not flag a distant date', () => {
    const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const result = describeDueDate(nextMonth);
    expect(result.overdue).toBe(false);
    expect(result.soon).toBe(false);
  });
});

describe('formatBytes', () => {
  it('scales the unit to the size', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('toQueryString', () => {
  it('joins arrays with commas', () => {
    expect(toQueryString({ status: ['TODO', 'IN_PROGRESS'] })).toBe('status=TODO%2CIN_PROGRESS');
  });

  it('drops empty and undefined values so they are not sent', () => {
    expect(toQueryString({ search: '', page: undefined, limit: 20 })).toBe('limit=20');
  });

  it('drops empty arrays', () => {
    expect(toQueryString({ status: [], page: 2 })).toBe('page=2');
  });
});
