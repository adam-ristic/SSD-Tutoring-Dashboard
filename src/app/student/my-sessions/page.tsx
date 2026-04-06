'use client';

import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import type { SessionItem } from '@/lib/my-sessions/types';
import { useDevIdentity } from '@/lib/devIdentity';
import {
  cancelSessionAction,
  getMySessionsAction,
  resolveStudentIdentityAction,
  rescheduleSessionAction,
} from './actions';
import {
  ConfirmCancelModal,
  DateGroupHeader,
  DateRangeFilter,
  DevIdentityBanner,
  MySessionsHeader,
  RescheduleModal,
  SessionCard,
  SessionsEmpty,
  SessionsLoading,
  Toast,
} from '@/components/my-sessions';

function groupSessionsByDate(sessions: SessionItem[]): Map<string, SessionItem[]> {
  const map = new Map<string, SessionItem[]>();
  for (const s of sessions) {
    const key = s.overview.date;
    const list = map.get(key) || [];
    list.push(s);
    map.set(key, list);
  }
  return map;
}

function minutesToHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function MySessionsPage() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>([
    dayjs().subtract(1, 'month').startOf('day'),
    dayjs().add(1, 'month').startOf('day'),
  ]);
  // In dev, DevIdentityMenu stores a WordPress user id override here.
  const { customerIdOverride: wpUserIdOverride, isHydrated } = useDevIdentity();
  const [resolvedAmeliaId, setResolvedAmeliaId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionItem | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (next: { type: 'success' | 'error'; text: string }) => {
    setToast(next);
    window.setTimeout(() => setToast(null), 4000);
  };

  const cacheKey =
    wpUserIdOverride != null ? `my_sessions_identity_wp_${wpUserIdOverride}` : null;

  const resolveIdentity = async (): Promise<number | null> => {
    if (wpUserIdOverride == null) return null;
    if (typeof window !== 'undefined' && cacheKey) {
      try {
        const raw = window.localStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { wp_id?: number; amelia_id?: number | null };
          if (parsed && parsed.wp_id === wpUserIdOverride && typeof parsed.amelia_id === 'number') {
            return parsed.amelia_id;
          }
          if (parsed && parsed.wp_id === wpUserIdOverride && parsed.amelia_id === null) {
            return null;
          }
        }
      } catch {
        // ignore
      }
    }

    const result = await resolveStudentIdentityAction(wpUserIdOverride);
    if (!result.success) {
      showToast({ type: 'error', text: result.error || 'Failed to resolve student identity' });
      return null;
    }
    const nextAmeliaId =
      typeof result.student.amelia_id === 'number' ? result.student.amelia_id : null;
    if (typeof window !== 'undefined' && cacheKey) {
      try {
        window.localStorage.setItem(
          cacheKey,
          JSON.stringify({ wp_id: result.student.wp_id, amelia_id: nextAmeliaId })
        );
      } catch {
        // ignore
      }
    }
    return nextAmeliaId;
  };

  const loadSessions = async () => {
    setLoading(true);
    try {
      const startDate = dateRange?.[0]?.format('YYYY-MM-DD') ?? '';
      const endDate = dateRange?.[1]?.format('YYYY-MM-DD') ?? '';
      if (wpUserIdOverride == null) {
        setResolvedAmeliaId(null);
        setSessions([]);
        return;
      }

      const ameliaId = await resolveIdentity();
      setResolvedAmeliaId(ameliaId);

      const result = await getMySessionsAction(wpUserIdOverride, startDate, endDate);
      if (!result.success) {
        showToast({ type: 'error', text: result.error || 'Failed to load sessions' });
        setSessions([]);
        return;
      }
      setSessions(result.sessions);
    } catch (error) {
      console.error('Failed to load sessions:', error);
      showToast({ type: 'error', text: 'Failed to load sessions' });
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isHydrated) return;
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, wpUserIdOverride]);

  const handleCancelSession = (session: SessionItem) => {
    setSelectedSession(session);
    setCancelModalOpen(true);
  };

  const handleRescheduleClick = (session: SessionItem) => {
    setSelectedSession(session);
    setRescheduleDate(dayjs(session.overview.date).format('YYYY-MM-DD'));
    setRescheduleTime(minutesToHHMM(session.overview.time));
    setRescheduleModalOpen(true);
  };

  const handleRescheduleSubmit = async () => {
    try {
      setRescheduling(true);

      if (!selectedSession) {
        showToast({ type: 'error', text: 'No session selected' });
        return;
      }
      if (!rescheduleDate || !rescheduleTime) {
        showToast({ type: 'error', text: 'Please select a date and time' });
        return;
      }
      const appointmentId = selectedSession.appointmentId;
      if (appointmentId == null || !Number.isFinite(appointmentId) || appointmentId <= 0) {
        showToast({ type: 'error', text: 'This session cannot be rescheduled yet.' });
        return;
      }

      const bookingId = parseInt(selectedSession.id);
      const result = await rescheduleSessionAction(
        bookingId,
        appointmentId,
        rescheduleDate,
        rescheduleTime
      );
      if (!result.success) {
        showToast({ type: 'error', text: result.error || 'Failed to reschedule session' });
        return;
      }

      showToast({ type: 'success', text: 'Session rescheduled successfully' });
      setRescheduleModalOpen(false);
      loadSessions();
    } catch (error: unknown) {
      console.error('Failed to reschedule session:', error);
      showToast({ type: 'error', text: 'Failed to reschedule session' });
    } finally {
      setRescheduling(false);
    }
  };

  const handleCancelConfirm = async () => {
    if (!selectedSession) {
      showToast({ type: 'error', text: 'No session selected' });
      return;
    }
    setCanceling(true);
    try {
      const bookingId = parseInt(selectedSession.id);
      const result = await cancelSessionAction(bookingId);
      if (!result.success) {
        showToast({ type: 'error', text: result.error || 'Failed to cancel session' });
        return;
      }
      showToast({ type: 'success', text: 'Session canceled successfully' });
      setCancelModalOpen(false);
      loadSessions();
    } catch (error) {
      console.error('Failed to cancel session:', error);
      showToast({ type: 'error', text: 'Failed to cancel session' });
    } finally {
      setCanceling(false);
    }
  };

  const groupedSessions = useMemo(() => {
    const map = groupSessionsByDate(sessions);
    return Array.from(map.entries()).sort(
      (a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime(),
    );
  }, [sessions]);

  const handleFilter = () => {
    loadSessions();
  };

  return (
    <main className="p-6">
      <MySessionsHeader />

      {toast && <Toast type={toast.type} text={toast.text} />}

      <DevIdentityBanner
        wpUserIdOverride={wpUserIdOverride}
        ameliaIdResolved={resolvedAmeliaId ?? undefined}
        isHydrated={Boolean(isHydrated)}
        hasStudent={wpUserIdOverride != null}
        isDev={process.env.NODE_ENV === 'development'}
      />

      <DateRangeFilter
        startDate={dateRange?.[0]?.format('YYYY-MM-DD') ?? ''}
        endDate={dateRange?.[1]?.format('YYYY-MM-DD') ?? ''}
        onStartDateChange={(value) =>
          setDateRange((prev) => (prev ? [dayjs(value), prev[1]] : null))
        }
        onEndDateChange={(value) =>
          setDateRange((prev) => (prev ? [prev[0], dayjs(value)] : null))
        }
        onFilter={handleFilter}
        disabled={loading}
      />

      {/* Sessions List */}
      <div>
        {loading ? (
          <SessionsLoading />
        ) : groupedSessions.length === 0 ? (
          <SessionsEmpty hasStudent={wpUserIdOverride != null} />
        ) : (
          groupedSessions.map(([dateKey, items]) => {
            return (
              <div key={dateKey} className="mb-8">
                <DateGroupHeader dateKey={dateKey} />

                {/* Timeline */}
                <div className="border-l-2 border-dashed border-secondary/30 pl-6">
                  {items.map((session) => {
                    const isExpanded = expandedId === session.id;

                    return (
                      <SessionCard
                        key={session.id}
                        session={session}
                        isExpanded={isExpanded}
                        onToggleExpand={() =>
                          setExpandedId(isExpanded ? null : session.id)
                        }
                        onReschedule={() => handleRescheduleClick(session)}
                        onCancel={() => handleCancelSession(session)}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {rescheduleModalOpen && (
        <RescheduleModal
          date={rescheduleDate}
          time={rescheduleTime}
          onDateChange={setRescheduleDate}
          onTimeChange={setRescheduleTime}
          onSubmit={handleRescheduleSubmit}
          onCancel={() => setRescheduleModalOpen(false)}
          loading={rescheduling}
        />
      )}

      {cancelModalOpen && (
        <ConfirmCancelModal
          onConfirm={handleCancelConfirm}
          onCancel={() => setCancelModalOpen(false)}
          loading={canceling}
        />
      )}
    </main>
  );
}
