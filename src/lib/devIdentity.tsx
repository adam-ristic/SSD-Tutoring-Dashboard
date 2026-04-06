'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

type DevIdentityState = {
  customerIdOverride?: number;
  professorIdOverride?: number;
  /** True after localStorage has been read (dev) or immediately (prod). Prevents profile load with stale undefined. */
  isHydrated?: boolean;
};

type DevIdentityContextValue = DevIdentityState & {
  setCustomerIdOverride: (id: number | undefined) => void;
  setProfessorIdOverride: (id: number | undefined) => void;
};

const defaultContextValue: DevIdentityContextValue = {
  customerIdOverride: undefined,
  professorIdOverride: undefined,
  isHydrated: true,
  setCustomerIdOverride: () => {},
  setProfessorIdOverride: () => {},
};

const DevIdentityContext = createContext<DevIdentityContextValue>(defaultContextValue);

const STORAGE_KEY = 'student_dashboard_next_dev_identity';
const isDevEnv = process.env.NODE_ENV === 'development';

function loadFromStorage(): DevIdentityState {
  if (!isDevEnv || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<DevIdentityState>;
    const customerId =
      typeof parsed.customerIdOverride === 'number'
        ? parsed.customerIdOverride
        : undefined;
    const professorId =
      typeof parsed.professorIdOverride === 'number'
        ? parsed.professorIdOverride
        : undefined;
    return { customerIdOverride: customerId, professorIdOverride: professorId };
  } catch {
    return {};
  }
}

function saveToStorage(state: DevIdentityState): void {
  if (!isDevEnv || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function DevIdentityProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [state, setState] = useState<DevIdentityState>(() =>
    isDevEnv ? { isHydrated: false } : { isHydrated: true }
  );

  useEffect(() => {
    if (!isDevEnv || typeof window === 'undefined') return;
    const initial = loadFromStorage();
    setState((prev) => ({ ...prev, ...initial, isHydrated: true }));
  }, []);

  const setCustomerIdOverride = useCallback((id: number | undefined) => {
    setState((prev) => {
      const next = { ...prev, customerIdOverride: id };
      if (isDevEnv && typeof window !== 'undefined') saveToStorage(next);
      return next;
    });
  }, []);

  const setProfessorIdOverride = useCallback((id: number | undefined) => {
    setState((prev) => {
      const next = { ...prev, professorIdOverride: id };
      if (isDevEnv && typeof window !== 'undefined') saveToStorage(next);
      return next;
    });
  }, []);

  const value: DevIdentityContextValue = {
    customerIdOverride: isDevEnv ? state.customerIdOverride : undefined,
    professorIdOverride: isDevEnv ? state.professorIdOverride : undefined,
    isHydrated: state.isHydrated ?? true,
    setCustomerIdOverride,
    setProfessorIdOverride,
  };

  return (
    <DevIdentityContext.Provider value={value}>
      {children}
    </DevIdentityContext.Provider>
  );
}

export function useDevIdentity(): DevIdentityContextValue {
  return useContext(DevIdentityContext);
}

