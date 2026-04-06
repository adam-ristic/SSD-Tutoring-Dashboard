'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { UserRole } from '@/components/RoleMenu';
import Header from './index';
import DevIdentityMenu from '@/components/DevIdentityMenu';
import RoleMenu from '@/components/RoleMenu';
import { setRoleCookie } from '@/app/actions/role';

const isDevelopment = process.env.NODE_ENV === 'development';

export interface HeaderWithRoleProps {
  /** Initial role from server (cookie). Default in dev is student. */
  initialRole: UserRole;
}

/**
 * Header with optional role menu (Student / Professor).
 * Role menu is only shown when NODE_ENV === 'development'.
 * On role change (dev only), sets cookie and refreshes so middleware/layouts see new role.
 */
export default function HeaderWithRole({ initialRole }: HeaderWithRoleProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const router = useRouter();

  useEffect(() => {
    setRole(initialRole);
  }, [initialRole]);

  const onRoleChange = async (newRole: UserRole) => {
    setRole(newRole);
    await setRoleCookie(newRole);
    const path = newRole === 'student' ? '/student' : '/professor';
    router.push(path);
  };

  return (
    <Header
      rightContent={
        isDevelopment ? (
          <div className="flex items-center gap-3">
            <DevIdentityMenu />
            <RoleMenu value={role} onChange={onRoleChange} />
          </div>
        ) : undefined
      }
    />
  );
}
