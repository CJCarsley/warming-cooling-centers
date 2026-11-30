export const DAY_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export const MAX_WINDOWS_PER_DAY = 3;

export interface TimeWindow {
  open: string;
  close: string;
}

export interface DayHours {
  closed: boolean;
  windows: TimeWindow[];
}

export type WeekHours = Record<DayKey, DayHours>;

function defaultDay(): DayHours {
  return { closed: true, windows: [{ open: '09:00', close: '17:00' }] };
}

function cloneDay(d: DayHours): DayHours {
  return { closed: d.closed, windows: d.windows.map((w) => ({ ...w })) };
}

function emptyWeek(): WeekHours {
  return DAY_KEYS.reduce((acc, d) => {
    acc[d] = defaultDay();
    return acc;
  }, {} as WeekHours);
}

function from12h(token: string): string | null {
  const m = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM|am|pm)$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const period = m[3].toUpperCase();
  if (h < 1 || h > 12 || min < 0 || min > 59) return null;
  if (period === 'AM') h = h === 12 ? 0 : h;
  else h = h === 12 ? 12 : h + 12;
  return `${h.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
}

const DAY_INDEX: Record<string, number> = {
  mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6,
};

export interface ParseResult {
  success: boolean;
  week: WeekHours;
}

export function parseHours(value: string): ParseResult {
  const trimmed = (value || '').trim();
  if (!trimmed) return { success: false, week: emptyWeek() };

  const week = emptyWeek();
  const seen = new Set<DayKey>();
  const segments = trimmed.split(/\s*;\s*/);

  for (const seg of segments) {
    const m = seg.match(/^([A-Za-z]+)(?:\s*[–—-]\s*([A-Za-z]+))?\s*:\s*(.+)$/);
    if (!m) return { success: false, week: emptyWeek() };
    const startIdx = DAY_INDEX[m[1].slice(0, 3).toLowerCase()];
    const endIdx = m[2] ? DAY_INDEX[m[2].slice(0, 3).toLowerCase()] : startIdx;
    if (startIdx === undefined || endIdx === undefined || endIdx < startIdx) {
      return { success: false, week: emptyWeek() };
    }

    const spec = m[3].trim();
    let dayHours: DayHours;
    if (/^closed$/i.test(spec)) {
      dayHours = defaultDay();
    } else if (/^open\s*24\s*hours?$/i.test(spec) || /^24\/7$/i.test(spec)) {
      dayHours = { closed: false, windows: [{ open: '00:00', close: '23:59' }] };
    } else {
      const windows: TimeWindow[] = [];
      for (const part of spec.split(/\s*,\s*/)) {
        const rangeMatch = part.match(/^(.+?)\s*[–—-]\s*(.+)$/);
        if (!rangeMatch) return { success: false, week: emptyWeek() };
        const open = from12h(rangeMatch[1]);
        const close = from12h(rangeMatch[2]);
        if (!open || !close) return { success: false, week: emptyWeek() };
        windows.push({ open, close });
      }
      if (windows.length === 0 || windows.length > MAX_WINDOWS_PER_DAY) {
        return { success: false, week: emptyWeek() };
      }
      dayHours = { closed: false, windows };
    }

    for (let k = startIdx; k <= endIdx; k++) {
      const key = DAY_KEYS[k];
      if (seen.has(key)) return { success: false, week: emptyWeek() };
      seen.add(key);
      week[key] = cloneDay(dayHours);
    }
  }

  if (seen.size !== DAY_KEYS.length) return { success: false, week: emptyWeek() };
  return { success: true, week };
}

/** Latest closing time of the day. Multi-window days close for good at the last window's close. */
export function lastClose(d: DayHours): string {
  return d.windows.reduce((latest, w) => (w.close > latest ? w.close : latest), d.windows[0].close);
}

/** True when any window ends at or before it starts (crosses midnight / zero-length). */
export function crossesMidnight(d: DayHours): boolean {
  return d.windows.some((w) => w.open >= w.close);
}
