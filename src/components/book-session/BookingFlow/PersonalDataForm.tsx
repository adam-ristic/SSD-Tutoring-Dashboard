'use client';

import { useState } from 'react';
import type { PersonalData, RecurrenceData } from '@/lib/book-session/types';
import Button from '@/components/Button';
import { cn } from '@/lib/utils';

export interface PersonalDataFormProps {
  initialValues?: Partial<PersonalData>;
  lockedIdentity?: { firstName: string; lastName: string; email: string };
  onValuesChange?: (values: PersonalData, recurrence?: RecurrenceData) => void;
  onSubmit?: (values: PersonalData, recurrence?: RecurrenceData) => void;
  submitLabel?: string;
  loading?: boolean;
  className?: string;
  /** Used to disable "Pay with package hours" when the student has no remaining hours. */
  availablePackageHours?: number | null;
  /** When true, form does not render its submit button (parent can render it with form={formId}) */
  hideSubmitButton?: boolean;
  /** Form id for external submit button (used when hideSubmitButton) */
  formId?: string;
}

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-secondary/20 bg-cards px-3 py-2 text-letters outline-none focus:ring-2 focus:ring-secondary/50';

export default function PersonalDataForm({
  initialValues = {},
  lockedIdentity,
  onValuesChange,
  onSubmit,
  submitLabel = 'Confirm & Book',
  loading = false,
  className,
  availablePackageHours,
  hideSubmitButton = false,
  formId = 'booking-personal-form',
}: PersonalDataFormProps) {
  const [personalInfo, setPersonalInfo] = useState<PersonalData>({
    firstName: lockedIdentity?.firstName ?? initialValues.firstName ?? '',
    lastName: lockedIdentity?.lastName ?? initialValues.lastName ?? '',
    email: lockedIdentity?.email ?? initialValues.email ?? '',
    studentFirstName: initialValues.studentFirstName ?? '',
    studentLastName: initialValues.studentLastName ?? '',
    coachNotes: initialValues.coachNotes ?? '',
    payWithPackageHours: initialValues.payWithPackageHours,
  });
  const [recurrence, setRecurrence] = useState<RecurrenceData>({
    repeatEvery: 1,
    repeatUnit: 'week',
    ends: 'after',
    endAfterOccurrences: 1,
  });
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);

  const updatePersonal = (updates: Partial<PersonalData>) => {
    const next = { ...personalInfo, ...updates };
    setPersonalInfo(next);
    onValuesChange?.(next, recurrence);
  };

  const updateRecurrence = (updates: Partial<RecurrenceData>) => {
    const next = { ...recurrence, ...updates };
    setRecurrence(next);
    onValuesChange?.(personalInfo, next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit?.(
      { ...personalInfo, uploadFiles: uploadFiles.length ? uploadFiles : undefined },
      recurrence
    );
  };

  return (
    <form
      id={formId}
      onSubmit={handleSubmit}
      className={cn('max-w-[600px] space-y-6', className)}
    >
      <section>
        <h3 className="mb-2 text-lg font-semibold text-letters">
          Personal Information
        </h3>
        {lockedIdentity ? (
          <div className="rounded-lg border border-secondary/20 bg-background px-4 py-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-letters/70">First name</p>
                <p className="mt-0.5 text-sm text-letters">{lockedIdentity.firstName}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-letters/70">Last name</p>
                <p className="mt-0.5 text-sm text-letters">{lockedIdentity.lastName}</p>
              </div>
            </div>
            <div className="mt-3">
              <p className="text-xs font-medium text-letters/70">Email</p>
              <p className="mt-0.5 text-sm text-letters">{lockedIdentity.email}</p>
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="firstName"
                  className="mb-1 block text-sm font-medium text-letters"
                >
                  First Name *
                </label>
                <input
                  id="firstName"
                  type="text"
                  required
                  value={personalInfo.firstName}
                  onChange={(e) => updatePersonal({ firstName: e.target.value })}
                  placeholder="Enter first name"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor="lastName"
                  className="mb-1 block text-sm font-medium text-letters"
                >
                  Last Name *
                </label>
                <input
                  id="lastName"
                  type="text"
                  required
                  value={personalInfo.lastName}
                  onChange={(e) => updatePersonal({ lastName: e.target.value })}
                  placeholder="Enter last name"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="mt-4">
              <label
                htmlFor="email"
                className="mb-1 block text-sm font-medium text-letters"
              >
                Email *
              </label>
              <input
                id="email"
                type="email"
                required
                value={personalInfo.email}
                onChange={(e) => updatePersonal({ email: e.target.value })}
                placeholder="Enter email"
                className={INPUT_CLASS}
              />
            </div>
          </>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="studentFirstName"
              className="mb-1 block text-sm font-medium text-letters"
            >
              Student&apos;s First Name
            </label>
            <input
              id="studentFirstName"
              type="text"
              value={personalInfo.studentFirstName ?? ''}
              onChange={(e) =>
                updatePersonal({ studentFirstName: e.target.value || undefined })
              }
              placeholder="Optional"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor="studentLastName"
              className="mb-1 block text-sm font-medium text-letters"
            >
              Student&apos;s Last Name
            </label>
            <input
              id="studentLastName"
              type="text"
              value={personalInfo.studentLastName ?? ''}
              onChange={(e) =>
                updatePersonal({ studentLastName: e.target.value || undefined })
              }
              placeholder="Optional"
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <div className="mt-4">
          <label
            htmlFor="uploadFiles"
            className="mb-1 block text-sm font-medium text-letters"
          >
            Upload files
          </label>
          <input
            id="uploadFiles"
            type="file"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              setUploadFiles(files);
            }}
            className="block w-full text-sm text-letters/80 file:mr-4 file:rounded-lg file:border-0 file:bg-secondary/10 file:px-4 file:py-2 file:text-secondary"
          />
        </div>
        <div className="mt-4">
          <label
            htmlFor="coachNotes"
            className="mb-1 block text-sm font-medium text-letters"
          >
            What would you like your coach to know before you meet?
          </label>
          <textarea
            id="coachNotes"
            rows={4}
            value={personalInfo.coachNotes ?? ''}
            onChange={(e) =>
              updatePersonal({ coachNotes: e.target.value || undefined })
            }
            placeholder="Optional notes for your coach"
            className="w-full rounded-lg border border-secondary/20 bg-cards px-3 py-2 text-letters outline-none focus:ring-2 focus:ring-secondary/50"
          />
        </div>

        <div className="mt-4 rounded-lg border border-secondary/20 bg-background px-4 py-3">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={Boolean(personalInfo.payWithPackageHours)}
              onChange={(e) =>
                updatePersonal({
                  payWithPackageHours: e.target.checked ? true : undefined,
                })
              }
              disabled={typeof availablePackageHours === 'number' && availablePackageHours <= 0}
              className="mt-1 h-4 w-4 rounded border-secondary/30 text-secondary focus:ring-secondary/50 disabled:opacity-50"
            />
            <div>
              <div className="text-sm font-medium text-letters">Pay with package hours</div>
              <div className="mt-0.5 text-xs text-letters/70">Consumes 1 hour from your remaining balance.</div>
              {typeof availablePackageHours === 'number' && availablePackageHours <= 0 ? (
                <div className="mt-2 text-xs text-amber-700">No package hours available.</div>
              ) : null}
            </div>
          </label>
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-lg font-semibold text-letters">Recurrence</h3>
        <p className="mb-4 text-sm text-letters/80">
          Choose when you want to repeat the appointment
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-letters">Repeat every</span>
          <input
            type="number"
            min={1}
            max={99}
            value={recurrence.repeatEvery}
            onChange={(e) =>
              updateRecurrence({
                repeatEvery: parseInt(e.target.value, 10) || 1,
              })
            }
            className="h-10 w-20 rounded-lg border border-secondary/20 bg-cards px-2 text-center text-letters"
          />
          <select
            value={recurrence.repeatUnit}
            onChange={(e) =>
              updateRecurrence({
                repeatUnit: e.target.value as 'day' | 'week' | 'month',
              })
            }
            className={INPUT_CLASS}
            style={{ width: '120px' }}
          >
            <option value="day">day</option>
            <option value="week">week</option>
            <option value="month">month</option>
          </select>
          <span className="text-sm text-letters">Ends</span>
          <select
            value={recurrence.ends}
            onChange={(e) =>
              updateRecurrence({
                ends: e.target.value as 'on' | 'after',
              })
            }
            className={INPUT_CLASS}
            style={{ width: '100px' }}
          >
            <option value="on">On date</option>
            <option value="after">After</option>
          </select>
          {recurrence.ends === 'after' && (
            <>
              <input
                type="number"
                min={1}
                value={recurrence.endAfterOccurrences ?? 1}
                onChange={(e) =>
                  updateRecurrence({
                    endAfterOccurrences: parseInt(e.target.value, 10) || 1,
                  })
                }
                className="h-10 w-16 rounded-lg border border-secondary/20 bg-cards px-2 text-center text-letters"
              />
              <span className="text-sm text-letters">occurrences</span>
            </>
          )}
        </div>
      </section>

      {!hideSubmitButton && (
        <div className="pt-4">
          <Button type="submit" variant="primary" size="lg" loading={loading}>
            {submitLabel}
          </Button>
        </div>
      )}
    </form>
  );
}
