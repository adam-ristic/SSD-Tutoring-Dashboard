'use client';

import React, { useState } from 'react';
import { useDevIdentity } from '@/lib/devIdentity';

const isDevelopment = process.env.NODE_ENV === 'development';

function parseId(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export default function DevIdentityMenu(): React.ReactElement | null {
  const { customerIdOverride, professorIdOverride, setCustomerIdOverride, setProfessorIdOverride } =
    useDevIdentity();
  const [open, setOpen] = useState(false);
  const [customerInput, setCustomerInput] = useState('');
  const [professorInput, setProfessorInput] = useState('');

  if (!isDevelopment) return null;

  const commitCustomer = () => {
    const id = parseId(customerInput);
    setCustomerIdOverride(id);
    setCustomerInput('');
  };

  const commitProfessor = () => {
    const id = parseId(professorInput);
    setProfessorIdOverride(id);
    setProfessorInput('');
  };

  const displayCustomer = customerInput !== '' ? customerInput : (customerIdOverride ?? '');
  const displayProfessor = professorInput !== '' ? professorInput : (professorIdOverride ?? '');

  return (
    <div className="relative text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-md border border-dashed border-secondary/60 px-2 py-1 text-[11px] font-medium text-secondary hover:bg-secondary/5"
      >
        Dev Identity
        <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-lg border border-secondary/30 bg-cards p-3 shadow-lg">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-letters/60">
            Dev Identity
          </div>
          <div className="space-y-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-letters/70">WP User ID (Student)</span>
              <input
                type="number"
                inputMode="numeric"
                className="h-7 rounded-md border border-secondary/40 bg-background px-2 text-[11px] text-letters focus:outline-none focus:ring-1 focus:ring-secondary"
                placeholder="e.g. 11"
                value={displayCustomer}
                onChange={(e) => setCustomerInput(e.target.value)}
                onBlur={commitCustomer}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-letters/70">Professor ID</span>
              <input
                type="number"
                inputMode="numeric"
                className="h-7 rounded-md border border-secondary/40 bg-background px-2 text-[11px] text-letters focus:outline-none focus:ring-1 focus:ring-secondary"
                placeholder="e.g. 1"
                value={displayProfessor}
                onChange={(e) => setProfessorInput(e.target.value)}
                onBlur={commitProfessor}
              />
            </label>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setCustomerIdOverride(undefined);
                setProfessorIdOverride(undefined);
                setCustomerInput('');
                setProfessorInput('');
              }}
              className="text-[11px] text-secondary/80 hover:underline"
            >
              Clear
            </button>
            <span className="text-[10px] text-letters/60">
              Dev only, ignored in production
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

