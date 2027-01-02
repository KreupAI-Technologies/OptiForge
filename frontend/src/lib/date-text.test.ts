import { daysLeftText, dateText, dateTimeText, percentOf, percentText, timeText, withNumbers } from './date-text';

describe('date-text', () => {
  it('formats dates and shows a dash when there is none', () => {
    expect(dateText('2026-03-05', 'en-GB', { timeZone: 'UTC' })).toBe('05/03/2026');
    expect(dateText(null)).toBe('—');
    expect(dateText('')).toBe('—');
    expect(dateTimeText('not a date')).toBe('—');
  });

  it("looks the same whatever the browser's language", () => {
    const at = new Date(2026, 0, 5, 14, 30);
    expect(dateText(at)).toBe('05 Jan 2026');
    expect(dateTimeText(at)).toBe('05 Jan 2026, 14:30');
    expect(timeText(at)).toBe('14:30');
  });

  it('gives 0 percent when there is no total', () => {
    expect(percentOf(1, 4)).toBe(25);
    expect(percentOf(0, 0)).toBe(0);
    expect(percentText(1, 3, 1)).toBe('33.3');
    expect(percentText(5, 0, 1)).toBe('0.0');
  });

  it('turns decimal text into numbers and leaves other fields alone', () => {
    const rows = [{ name: 'A', cost: '12.50' as unknown as number }];
    expect(withNumbers(rows, ['cost'])).toEqual([{ name: 'A', cost: 12.5 }]);
  });
});

describe('daysLeftText', () => {
  it.each([
    [12, '12 days left'],
    [1, '1 day left'],
    [0, 'due today'],
    [-127, '127 days overdue'],
  ])('%s reads as %s', (days, text) => expect(daysLeftText(days)).toBe(text));
});
