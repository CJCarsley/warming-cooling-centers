import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DAY_KEYS,
  MAX_WINDOWS_PER_DAY,
  parseHours,
  serializeHours,
  type DayHours,
  type DayKey,
  type WeekHours,
} from '../../utils/hours';
import styles from './HoursEditor.module.css';

interface Props {
  id?: string;
  value: string;
  onChange: (newValue: string) => void;
  required?: boolean;
  maxLength?: number;
}

function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${Math.floor(total / 60).toString().padStart(2, '0')}:${(total % 60).toString().padStart(2, '0')}`;
}

export default function HoursEditor({ id, value, onChange, required, maxLength }: Props) {
  const { t } = useTranslation();

  const parsed = useMemo(() => parseHours(value), [value]);
  const lastValueRef = useRef(value);
  const [week, setWeek] = useState<WeekHours>(parsed.week);
  const [touched, setTouched] = useState(parsed.success);

  useEffect(() => {
    if (value !== lastValueRef.current) {
      lastValueRef.current = value;
      const next = parseHours(value);
      setWeek(next.week);
      setTouched(next.success);
    }
  }, [value]);

  const showRawWarning = !parsed.success && !!value && !touched;
  const serializedLength = useMemo(() => serializeHours(week).length, [week]);
  const overLimit = touched && maxLength !== undefined && serializedLength > maxLength;

  function mutateDay(day: DayKey, fn: (d: DayHours) => DayHours) {
    const next: WeekHours = { ...week, [day]: fn(week[day]) };
    const serialized = serializeHours(next);
    lastValueRef.current = serialized;
    setWeek(next);
    setTouched(true);
    onChange(serialized);
  }

  function setTime(day: DayKey, index: number, patch: { open?: string; close?: string }) {
    mutateDay(day, (d) => ({
      ...d,
      windows: d.windows.map((w, i) => (i === index ? { ...w, ...patch } : w)),
    }));
  }

  function addWindow(day: DayKey) {
    mutateDay(day, (d) => {
      const prev = d.windows[d.windows.length - 1];
      return {
        ...d,
        windows: [...d.windows, { open: addMinutes(prev.close, 60), close: addMinutes(prev.close, 120) }],
      };
    });
  }

  function removeWindow(day: DayKey, index: number) {
    mutateDay(day, (d) => ({
      ...d,
      windows: d.windows.length > 1 ? d.windows.filter((_, i) => i !== index) : d.windows,
    }));
  }

  const describedBy = [
    showRawWarning ? `${id}-warning` : null,
    overLimit ? `${id}-length` : null,
  ].filter(Boolean).join(' ') || undefined;

  return (
    <fieldset className={styles.editor} aria-describedby={describedBy}>
      <legend className={styles.srOnly}>{t('admin.hours.legend')}</legend>
      {showRawWarning && (
        <p id={`${id}-warning`} className={styles.warning} role="status">
          {t('admin.hours.parseWarning')} <strong>{value}</strong>
        </p>
      )}
      {overLimit && (
        <p id={`${id}-length`} className={styles.warning} role="alert">
          {t('admin.hours.tooLong', { len: serializedLength, max: maxLength })}
        </p>
      )}
      <table className={styles.table} role="presentation">
        <tbody>
          {DAY_KEYS.map((day) => {
            const d = week[day];
            const dayName = t(`admin.hours.day.${day.toLowerCase()}`);
            const closedId = `${id}-${day}-closed`;
            const multi = d.windows.length > 1;
            return (
              <tr key={day} className={styles.row}>
                <th scope="row" className={styles.dayLabel}>
                  {dayName}
                </th>
                <td className={styles.timeCell}>
                  {d.windows.map((w, i) => {
                    const openId = `${id}-${day}-open-${i}`;
                    const closeId = `${id}-${day}-close-${i}`;
                    return (
                      <div key={i} className={styles.windowRow}>
                        <label htmlFor={openId} className={styles.srOnly}>
                          {multi
                            ? t('admin.hours.openTimeN', { day: dayName, n: i + 1 })
                            : t('admin.hours.openTime', { day: dayName })}
                        </label>
                        <input
                          id={openId}
                          type="time"
                          className={styles.timeInput}
                          value={w.open}
                          disabled={d.closed}
                          required={required && !d.closed}
                          onChange={(e) => setTime(day, i, { open: e.target.value })}
                        />
                        <span className={styles.dash} aria-hidden="true">–</span>
                        <label htmlFor={closeId} className={styles.srOnly}>
                          {multi
                            ? t('admin.hours.closeTimeN', { day: dayName, n: i + 1 })
                            : t('admin.hours.closeTime', { day: dayName })}
                        </label>
                        <input
                          id={closeId}
                          type="time"
                          className={styles.timeInput}
                          value={w.close}
                          disabled={d.closed}
                          required={required && !d.closed}
                          onChange={(e) => setTime(day, i, { close: e.target.value })}
                        />
                        {multi && (
                          <button
                            type="button"
                            className={styles.removeButton}
                            disabled={d.closed}
                            onClick={() => removeWindow(day, i)}
                            aria-label={t('admin.hours.removeWindow', { day: dayName, n: i + 1 })}
                          >
                            <span aria-hidden="true">×</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {!d.closed && d.windows.length < MAX_WINDOWS_PER_DAY && (
                    <button
                      type="button"
                      className={styles.addButton}
                      onClick={() => addWindow(day)}
                      aria-label={t('admin.hours.addWindowAria', { day: dayName })}
                    >
                      <span aria-hidden="true">+ </span>
                      {t('admin.hours.addWindow')}
                    </button>
                  )}
                </td>
                <td className={styles.closedCell}>
                  <label htmlFor={closedId} className={styles.closedLabel}>
                    <input
                      id={closedId}
                      type="checkbox"
                      checked={d.closed}
                      onChange={(e) => mutateDay(day, (prev) => ({ ...prev, closed: e.target.checked }))}
                    />
                    {t('admin.hours.closed')}
                  </label>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </fieldset>
  );
}
