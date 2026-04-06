'use client';

import { useEffect, useMemo, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import DateStep from './DateStep';
import TimeStep from './TimeStep';
import PersonalDataForm from './PersonalDataForm';
import Button from '@/components/Button';
import type { TimeSlot } from '@/lib/book-session/types';
import type { PersonalData, RecurrenceData } from '@/lib/book-session/types';
import { HiCheckCircle } from 'react-icons/hi2';
import { cn } from '@/lib/utils';
import {
  createBookingAction,
  getAvailabilityAction,
  getStudentIdentityAction,
} from '@/app/student/book-session/[subjectSlug]/[courseSlug]/[professorId]/book/actions';
import { getStudentPackageHoursAction } from '@/app/student/book-session/actions';
import { useDevIdentity } from '@/lib/devIdentity';

export type BookingStep = 'date-time' | 'personal-data';

export interface BookingFlowProps {
  subjectSlug: string;
  courseSlug: string;
  professorId: string;
  onSuccess?: () => void;
}

export default function BookingFlow({
  subjectSlug,
  courseSlug,
  professorId,
  onSuccess,
}: BookingFlowProps) {
  const [step, setStep] = useState<BookingStep>('date-time');
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<TimeSlot | null>(null);
  const [activeMonth, setActiveMonth] = useState<Dayjs>(dayjs().startOf('month'));
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [slotsByDate, setSlotsByDate] = useState<Record<string, TimeSlot[]>>({});
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitWarning, setSubmitWarning] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const { customerIdOverride, professorIdOverride } = useDevIdentity();
  const [studentIdentityLoading, setStudentIdentityLoading] = useState(false);
  const [studentIdentityError, setStudentIdentityError] = useState<string | null>(null);
  const [lockedIdentity, setLockedIdentity] = useState<
    { firstName: string; lastName: string; email: string; ameliaId: number } | null
  >(null);
  const [packageHoursAvailable, setPackageHoursAvailable] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadAvailability = async () => {
      setAvailabilityLoading(true);
      setAvailabilityError(null);
      const result = await getAvailabilityAction(
        subjectSlug,
        professorId,
        activeMonth.format('YYYY-MM-DD')
      );
      if (cancelled) return;
      if (result.success) {
        setSlotsByDate(result.slotsByDate);
      } else {
        setSlotsByDate({});
        setAvailabilityError(result.error);
      }
      setAvailabilityLoading(false);
    };
    void loadAvailability();
    return () => {
      cancelled = true;
    };
  }, [subjectSlug, professorId, activeMonth]);

  useEffect(() => {
    let cancelled = false;
    const wpUserId = customerIdOverride;
    if (wpUserId == null) {
      setLockedIdentity(null);
      setStudentIdentityError(null);
      setStudentIdentityLoading(false);
      return;
    }

    const cacheKey = `booking_identity_wp_${wpUserId}`;
    const load = async () => {
      setStudentIdentityLoading(true);
      setStudentIdentityError(null);
      try {
        if (typeof window !== 'undefined') {
          const raw = window.localStorage.getItem(cacheKey);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              wp_id?: number;
              amelia_id?: number | null;
              first_name?: string | null;
              last_name?: string | null;
              email?: string | null;
            };
            if (
              parsed &&
              parsed.wp_id === wpUserId &&
              typeof parsed.amelia_id === 'number' &&
              typeof parsed.first_name === 'string' &&
              typeof parsed.last_name === 'string' &&
              typeof parsed.email === 'string'
            ) {
              setLockedIdentity({
                firstName: parsed.first_name,
                lastName: parsed.last_name,
                email: parsed.email,
                ameliaId: parsed.amelia_id,
              });
              setStudentIdentityLoading(false);
              return;
            }
          }
        }

        const result = await getStudentIdentityAction(wpUserId);
        if (cancelled) return;
        if (!result.success) {
          setLockedIdentity(null);
          setStudentIdentityError(result.error);
          setStudentIdentityLoading(false);
          return;
        }
        const ameliaId = result.amelia_id;
        const first = (result.first_name ?? '').trim();
        const last = (result.last_name ?? '').trim();
        const email = (result.email ?? '').trim();
        if (!ameliaId || !first || !last || !email) {
          setLockedIdentity(null);
          setStudentIdentityError('Student profile is missing required identity fields.');
          setStudentIdentityLoading(false);
          return;
        }
        const next = { firstName: first, lastName: last, email, ameliaId };
        setLockedIdentity(next);
        setStudentIdentityLoading(false);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              cacheKey,
              JSON.stringify({
                wp_id: result.wp_id,
                amelia_id: result.amelia_id,
                first_name: result.first_name,
                last_name: result.last_name,
                email: result.email,
              })
            );
          } catch {
            // ignore
          }
        }
      } catch (e) {
        if (cancelled) return;
        setLockedIdentity(null);
        setStudentIdentityError(e instanceof Error ? e.message : 'Failed to load student profile');
        setStudentIdentityLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [customerIdOverride]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const wpUserId = customerIdOverride;
      if (wpUserId == null) {
        setPackageHoursAvailable(null);
        return;
      }
      const res = await getStudentPackageHoursAction(wpUserId);
      if (cancelled) return;
      if (res.success) {
        setPackageHoursAvailable(res.total_remaining_hours);
      } else {
        setPackageHoursAvailable(0);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [customerIdOverride]);

  const availableDates = useMemo(() => Object.keys(slotsByDate), [slotsByDate]);
  const currentDateKey = selectedDate?.format('YYYY-MM-DD') ?? '';
  const availableSlotsForSelectedDate = currentDateKey
    ? slotsByDate[currentDateKey] ?? []
    : [];

  useEffect(() => {
    if (!selectedTimeSlot) return;
    const exists = availableSlotsForSelectedDate.some(
      (slot) => slot.id === selectedTimeSlot.id
    );
    if (!exists) setSelectedTimeSlot(null);
  }, [availableSlotsForSelectedDate, selectedTimeSlot]);

  const handleDateChange = (date: Dayjs | null) => {
    setSelectedDate(date);
    if (!date) setSelectedTimeSlot(null);
  };

  const handleTimeSelect = (slot: TimeSlot) => {
    setSelectedTimeSlot(slot);
  };

  const handleFormSubmit = async (data: PersonalData, rec?: RecurrenceData) => {
    if (!selectedDate || !selectedTimeSlot) {
      setSubmitError('Please select a valid date and time slot.');
      return;
    }
    setSubmitLoading(true);
    setSubmitError(null);
    setSubmitWarning(null);
    setSubmitSuccess(false);
    try {
      const bookingStart = `${selectedDate.format('YYYY-MM-DD')} ${selectedTimeSlot.start}`;
      const effectiveIdentity = lockedIdentity
        ? {
            firstName: lockedIdentity.firstName,
            lastName: lockedIdentity.lastName,
            email: lockedIdentity.email,
          }
        : {
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
          };
      const result = await createBookingAction(
        subjectSlug,
        courseSlug,
        professorIdOverride ? String(professorIdOverride) : professorId,
        bookingStart,
        {
          firstName: effectiveIdentity.firstName,
          lastName: effectiveIdentity.lastName,
          email: effectiveIdentity.email,
          studentFirstName: data.studentFirstName,
          studentLastName: data.studentLastName,
          coachNotes: data.coachNotes,
          payWithPackageHours: Boolean(data.payWithPackageHours),
        },
        rec,
        lockedIdentity
          ? {
              customerIdOverride: lockedIdentity.ameliaId,
              professorIdOverride,
              wpUserIdOverride: customerIdOverride ?? undefined,
            }
          : undefined
      );
      if (result.success) {
        setSubmitError(null);
        setSubmitWarning(result.warning ?? null);
        setSubmitSuccess(true);
        onSuccess?.();
      } else {
        setSubmitError(result.error);
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const canProceedToPersonalData =
    selectedDate != null && selectedTimeSlot != null;

  return (
    <div className="rounded-xl border border-secondary/20 bg-cards shadow-md overflow-hidden">
      {/* Two-step progress bar */}
      <div className="flex items-center justify-center gap-4  px-6 py-4 my-3">
        <div
          className={cn(
            'flex items-center gap-2',
            step === 'date-time'
              ? 'text-secondary font-semibold'
              : 'text-letters/70'
          )}
        >
          {step === 'personal-data' ? (
            <HiCheckCircle className="size-5 shrink-0 text-secondary" aria-hidden />
          ) : (
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-cards text-sm font-semibold"
              aria-hidden
            >
              1
            </span>
          )}
          <span>Date-Time</span>
        </div>
        <div className="h-px w-8 shrink-0 bg-secondary/30" aria-hidden />
        <div
          className={cn(
            'flex items-center gap-2',
            step === 'personal-data'
              ? 'text-secondary font-semibold'
              : 'text-letters/70'
          )}
        >
          {step === 'personal-data' ? (
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-cards text-sm font-semibold"
              aria-hidden
            >
              2
            </span>
          ) : (
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full border border-secondary/50 bg-transparent text-sm font-medium"
              aria-hidden
            >
              2
            </span>
          )}
          <span>Personal Data</span>
        </div>
      </div>

      {/* Card content */}
      <div className="p-6">
        {step === 'date-time' ? (
          <div className="flex flex-col gap-8">
            <div className="flex flex-col lg:flex-row">
              <DateStep
                value={selectedDate}
                onChange={handleDateChange}
                availableDates={availableDates}
                onMonthChange={setActiveMonth}
                loading={availabilityLoading}
              />

              {selectedDate && (
                <TimeStep
                  slots={availableSlotsForSelectedDate}
                  selectedSlot={selectedTimeSlot}
                  onSelect={handleTimeSelect}
                  loading={availabilityLoading}
                  className={cn(`mx-auto`)}
                />
              )}
            </div>
            {availabilityError && (
              <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
                {availabilityError}
              </p>
            )}

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="lg"
                onClick={() => setStep('personal-data')}
                disabled={!canProceedToPersonalData}
              >
                Next Step: Personal Data
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {submitSuccess && (
              <p className="flex items-center gap-2 rounded-lg bg-green-50 px-4 py-2 text-sm text-green-800" role="status">
                <HiCheckCircle className="size-5 shrink-0 text-green-600" aria-hidden />
                Booking confirmed! Redirecting to My Sessions…
              </p>
            )}
            {submitError && (
              <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
                {submitError}
              </p>
            )}
            {submitWarning && (
              <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800" role="alert">
                {submitWarning}
              </p>
            )}
            {studentIdentityError && (
              <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800" role="alert">
                {studentIdentityError}
              </p>
            )}
            <PersonalDataForm
              initialValues={{}}
              lockedIdentity={
                lockedIdentity
                  ? {
                      firstName: lockedIdentity.firstName,
                      lastName: lockedIdentity.lastName,
                      email: lockedIdentity.email,
                    }
                  : undefined
              }
              onSubmit={handleFormSubmit}
              submitLabel="Confirm & Book"
              loading={submitLoading || studentIdentityLoading}
              hideSubmitButton
              formId="booking-personal-form"
              availablePackageHours={packageHoursAvailable}
              className="mx-auto"
            />
            <div className="flex justify-between pt-4">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setStep('date-time')}
                disabled={submitLoading}
              >
                Previous Step
              </Button>
              <Button
                type="submit"
                form="booking-personal-form"
                variant="primary"
                size="lg"
                loading={submitLoading}
              >
                Confirm & Book
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
