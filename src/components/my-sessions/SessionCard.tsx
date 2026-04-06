'use client';

import Link from 'next/link';
import {
  HiChevronDown,
  HiChevronUp,
  HiLink,
  HiMapPin,
  HiClock,
  HiCurrencyDollar,
  HiUser,
  HiPlus,
} from 'react-icons/hi2';
import Card from '@/components/Card';
import type { SessionItem, SessionStatus } from '@/lib/my-sessions/types';
import { formatTime, formatCurrencyCAD } from '@/lib/my-sessions/utils';

const STATUS_CONFIG: Record<
  SessionStatus,
  { label: string; bgColor: string; dotColor: string }
> = {
  approved: { label: 'Approved', bgColor: 'bg-green-100', dotColor: 'bg-green-500' },
  pending: { label: 'Pending', bgColor: 'bg-amber-100', dotColor: 'bg-amber-500' },
  canceled: { label: 'Canceled', bgColor: 'bg-red-100', dotColor: 'bg-red-500' },
};

interface SessionCardProps {
  session: SessionItem;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onReschedule: () => void;
  onCancel: () => void;
}

export default function SessionCard({
  session,
  isExpanded,
  onToggleExpand,
  onReschedule,
  onCancel,
}: SessionCardProps) {
  const status = STATUS_CONFIG[session.overview.status];
  const showPayLink =
    session.overview.status !== 'canceled' && !!session.overview.paylink;

  return (
    <Card className="mb-4 shadow-sm" padding="md">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded bg-secondary/10 px-3 py-1 text-sm font-medium text-letters">
          {formatTime(session.overview.time)}
        </span>
        <span className="flex-1 font-semibold text-letters">
          {session.overview.sessionTitle}
        </span>
        <span
          className={`rounded-full px-3 py-1 text-sm font-medium ${status.bgColor}`}
        >
          <span
            className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${status.dotColor}`}
          />
          {status.label}
        </span>
        {showPayLink && (
          <button
            type="button"
            onClick={() => window.open(session.overview.paylink, '_blank')}
            className="rounded bg-primary px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-primary/90"
          >
            Pay now
          </button>
        )}
        <button
          type="button"
          onClick={onToggleExpand}
          className="inline-flex items-center gap-1 rounded p-1 text-letters/60 hover:bg-secondary/10"
          aria-expanded={isExpanded}
        >
          {isExpanded ? (
            <HiChevronUp className="h-5 w-5" />
          ) : (
            <HiChevronDown className="h-5 w-5" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="mt-4 space-y-2 border-t border-secondary/20 pt-4">
          <div className="flex gap-10">
            <div className="flex items-center gap-3 text-sm text-letters/80">
              <HiUser className="h-4 w-4 shrink-0" />
              <span>{session.expandable.tutorName}</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-letters/80">
              <HiCurrencyDollar className="h-4 w-4 shrink-0" />
              <span>{formatCurrencyCAD(session.expandable.sessionValue)}</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-letters/80">
              <HiClock className="h-4 w-4 shrink-0" />
              <span>{session.expandable.sessionTime} min</span>
            </div>
          </div>
   
          {session.expandable.lessonSpaceLink && (
            <div className="flex items-center gap-3 text-sm text-letters/80">
              <HiLink className="h-4 w-4 shrink-0" />
              <a
                href={session.expandable.lessonSpaceLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                Lesson Space link
              </a>
            </div>
          )}
          {session.expandable.extrasCount !== undefined &&
            session.expandable.extrasCount > 0 && (
              <div className="flex items-center gap-3 text-sm text-letters/80">
                <HiPlus className="h-4 w-4 shrink-0" />
                <span>+ {session.expandable.extrasCount} Extras</span>
              </div>
            )}
          {session.expandable.location && (
            <div className="flex items-center gap-3 text-sm text-letters/80">
              <HiMapPin className="h-4 w-4 shrink-0" />
              <span>{session.expandable.location}</span>
            </div>
          )}

          <div className="mt-4 flex gap-2 border-t border-secondary/20 pt-4">
            {typeof session.id === 'string' && session.id.trim().length > 0 && (
              <Link
                href={`/student/my-sessions/${session.id}`}
                className="flex-1 rounded px-3 py-2 text-center text-sm font-medium text-secondary hover:bg-secondary/10"
              >
                Notes
              </Link>
            )}
            <button
              type="button"
              onClick={onReschedule}
              disabled={session.overview.status === 'canceled'}
              className="flex-1 rounded px-3 py-2 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
            >
              Reschedule
            </button>
            <button
              type="button"
              onClick={onCancel}
              disabled={session.overview.status === 'canceled'}
              className="flex-1 rounded px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
