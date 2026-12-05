import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DateTimePicker,
  buildMonthCalendarCells,
  getCurrentCstHHMM,
  parseHHMM,
  shiftDateByDays,
  shiftDateByMonths,
} from '../src/components/DateTimePicker';

describe('DateTimePicker component & helpers', () => {
  it('shifts dates by days and clamps month-end accurately', () => {
    expect(shiftDateByDays('2026-12-03', 1)).toBe('2026-12-04');
    expect(shiftDateByDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(shiftDateByMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftDateByMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(shiftDateByMonths('2026-12-03', 12)).toBe('2027-12-03');
  });

  it('builds valid month grid cells and parses/clamps HH:MM CST times', () => {
    const decCells = buildMonthCalendarCells('2026-12');
    const dayCells = decCells.filter((c) => c.day !== null);
    expect(dayCells).toHaveLength(31);
    expect(dayCells[0].dateKey).toBe('2026-12-01');
    expect(dayCells[30].dateKey).toBe('2026-12-31');

    expect(parseHHMM('14:30')).toEqual({ hour: '14', minute: '30' });
    expect(parseHHMM('9:5')).toEqual({ hour: '09', minute: '05' });
    expect(parseHHMM('99:99')).toEqual({ hour: '23', minute: '59' });
    expect(parseHHMM('invalid')).toEqual({ hour: '09', minute: '00' });

    const cst = getCurrentCstHHMM(new Date('2026-12-03T06:45:00Z'));
    expect(cst).toBe('14:45');
  });

  it('renders date, time, and datetime triggers cleanly in SSR', () => {
    const dateHtml = renderToStaticMarkup(
      React.createElement(DateTimePicker, {
        lang: 'zh',
        mode: 'date',
        dateValue: '2026-12-15',
        presets: 'billing',
        testId: 'sub-date',
      })
    );
    expect(dateHtml).toContain('data-testid="sub-date"');
    expect(dateHtml).toContain('2026-12-15');

    const timeHtml = renderToStaticMarkup(
      React.createElement(DateTimePicker, {
        lang: 'zh',
        mode: 'time',
        timeValue: '22:30',
        testId: 'quiet-start',
      })
    );
    expect(timeHtml).toContain('data-testid="quiet-start"');
    expect(timeHtml).toContain('22:30');

    const dtHtml = renderToStaticMarkup(
      React.createElement(DateTimePicker, {
        lang: 'zh',
        mode: 'datetime',
        dateValue: '2026-12-05',
        timeValue: '14:30',
        testId: 'countdown-dt',
      })
    );
    expect(dtHtml).toContain('data-testid="countdown-dt"');
    expect(dtHtml).toContain('2026-12-05 14:30');
  });
});
