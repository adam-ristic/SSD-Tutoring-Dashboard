'use client';

import { useEffect, useMemo, useState } from 'react';
import Card from '@/components/Card';
import { useDevIdentity } from '@/lib/devIdentity';
import type { AmeliaWeekdayKey, AmeliaWorkingHours, AmeliaWorkingHoursInterval } from '@/lib/persistence/amelia';
import { getWorkingHoursAction, updateWorkingHoursAction } from '@/app/professor/working-hours/actions';

const DAYS: { key: AmeliaWeekdayKey; label: string }[] = [
  { key: 'monday', label: 'Mon' },
  { key: 'tuesday', label: 'Tue' },
  { key: 'wednesday', label: 'Wed' },
  { key: 'thursday', label: 'Thu' },
  { key: 'friday', label: 'Fri' },
  { key: 'saturday', label: 'Sat' },
  { key: 'sunday', label: 'Sun' },
];

function emptyWorkingHours(): AmeliaWorkingHours {
  return {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
    sunday: [],
  };
}

function clampInterval(interval: AmeliaWorkingHoursInterval): AmeliaWorkingHoursInterval {
  const start = interval.startTime;
  const end = interval.endTime;
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
    return { startTime: '09:00', endTime: '17:00' };
  }
  if (start >= end) return { startTime: start, endTime: start === '23:59' ? '23:59' : '17:00' };
  return interval;
}

export default function ProfessorWorkingHoursContent() {
  const { professorIdOverride, isHydrated } = useDevIdentity();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [providerId, setProviderId] = useState<number | null>(null);
  const [hours, setHours] = useState<AmeliaWorkingHours>(emptyWorkingHours());
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isHydrated) return;
    if (!professorIdOverride || professorIdOverride <= 0) {
      setProviderId(null);
      setHours(emptyWorkingHours());
      setLoading(false);
      return;
    }
    setLoading(true);
    setMessage(null);
    getWorkingHoursAction(professorIdOverride).then((res) => {
      if (res.success) {
        setProviderId(res.providerId);
        setHours(res.workingHours);
      } else {
        setMessage({ type: 'error', text: res.error });
      }
      setLoading(false);
    });
  }, [isHydrated, professorIdOverride]);

  const totalIntervals = useMemo(() => {
    return Object.values(hours).reduce((acc, list) => acc + (Array.isArray(list) ? list.length : 0), 0);
  }, [hours]);

  const toggleDay = (day: AmeliaWeekdayKey) => {
    setHours((prev) => {
      const isOn = prev[day].length > 0;
      return { ...prev, [day]: isOn ? [] : [{ startTime: '09:00', endTime: '17:00' }] };
    });
  };

  const addInterval = (day: AmeliaWeekdayKey) => {
    setHours((prev) => ({ ...prev, [day]: [...prev[day], { startTime: '09:00', endTime: '17:00' }] }));
  };

  const removeInterval = (day: AmeliaWeekdayKey, idx: number) => {
    setHours((prev) => ({ ...prev, [day]: prev[day].filter((_, i) => i !== idx) }));
  };

  const updateInterval = (
    day: AmeliaWeekdayKey,
    idx: number,
    patch: Partial<AmeliaWorkingHoursInterval>
  ) => {
    setHours((prev) => {
      const next = prev[day].map((it, i) => (i === idx ? clampInterval({ ...it, ...patch }) : it));
      return { ...prev, [day]: next };
    });
  };

  const handleSave = async () => {
    if (!professorIdOverride || professorIdOverride <= 0) {
      setMessage({ type: 'error', text: 'Select a professor in dev identity to edit working hours.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await updateWorkingHoursAction(professorIdOverride, hours);
      if (res.success) {
        setProviderId(res.providerId);
        setHours(res.workingHours);
        setMessage({ type: 'success', text: 'Working hours updated.' });
      } else {
        setMessage({ type: 'error', text: res.error });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold text-letters">Working hours</h1>
        <div className="flex justify-center py-12 text-letters/80">Loading working hours…</div>
      </main>
    );
  }

  if (!professorIdOverride || professorIdOverride <= 0) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold text-letters">Working hours</h1>
        <p className="mt-4 text-sm text-letters/70">
          In development, set a professor id in the header dev identity switcher to edit your working hours.
        </p>
      </main>
    );
  }

  return (
    <main className="p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-letters">Working hours</h1>
          <p className="mt-1 text-sm text-letters/70">
            Choose which days you work and the time ranges students can book.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs text-letters/60">
            {providerId ? `Amelia provider #${providerId}` : 'Amelia provider not linked'}
            {totalIntervals ? ` · ${totalIntervals} slots` : ''}
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || providerId == null}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {message && (
        <p
          className={`mt-3 text-sm ${message.type === 'success' ? 'text-green-600' : 'text-red-600'}`}
          role="alert"
        >
          {message.text}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card className="h-fit">
          <h2 className="text-lg font-semibold text-letters">Days</h2>
          <p className="mt-1 text-sm text-letters/70">
            Toggle days on/off. Turning a day on adds a default time range you can adjust.
          </p>

          <div className="mt-4 grid grid-cols-7 gap-2">
            {DAYS.map(({ key, label }) => {
              const isOn = hours[key].length > 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleDay(key)}
                  className={`rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
                    isOn
                      ? 'bg-secondary text-white'
                      : 'bg-secondary/10 text-letters hover:bg-secondary/15'
                  }`}
                  aria-pressed={isOn}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-letters">Time ranges</h2>
          <p className="mt-1 text-sm text-letters/70">
            Add one or more ranges per day (e.g. 09:00–12:00 and 13:00–17:00).
          </p>

          <div className="mt-4 space-y-5">
            {DAYS.map(({ key, label }) => {
              const intervals = hours[key];
              const isOn = intervals.length > 0;
              return (
                <div key={key} className="rounded-lg border border-secondary/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-letters">{label}</div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs ${isOn ? 'text-letters/60' : 'text-letters/40'}`}>
                        {isOn ? `${intervals.length} range${intervals.length === 1 ? '' : 's'}` : 'Off'}
                      </span>
                      <button
                        type="button"
                        onClick={() => addInterval(key)}
                        disabled={!isOn}
                        className="rounded-md px-3 py-1 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
                      >
                        + Add
                      </button>
                    </div>
                  </div>

                  {isOn ? (
                    <div className="mt-3 space-y-2">
                      {intervals.map((it, idx) => (
                        <div key={`${key}-${idx}`} className="flex flex-wrap items-center gap-2">
                          <label className="text-xs text-letters/60">Start</label>
                          <input
                            type="time"
                            value={it.startTime}
                            onChange={(e) => updateInterval(key, idx, { startTime: e.target.value })}
                            className="rounded-md border border-secondary/20 bg-background px-2 py-1 text-sm text-letters"
                          />
                          <label className="text-xs text-letters/60">End</label>
                          <input
                            type="time"
                            value={it.endTime}
                            onChange={(e) => updateInterval(key, idx, { endTime: e.target.value })}
                            className="rounded-md border border-secondary/20 bg-background px-2 py-1 text-sm text-letters"
                          />
                          <button
                            type="button"
                            onClick={() => removeInterval(key, idx)}
                            className="ml-auto rounded-md px-3 py-1 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-letters/50">
                      Toggle this day on to add time ranges.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </main>
  );
}

