'use client';

import { useEffect, useState } from 'react';
import {
  HiOutlineUser,
  HiOutlineEnvelope,
  HiOutlinePhone,
  HiOutlineCamera,
  HiOutlineLockClosed,
} from 'react-icons/hi2';
import type { Profile, NotificationPrefs } from '@/lib/persistence';
import {
  getNotificationPrefsAction,
  updateNotificationPrefsAction,
  changePasswordAction,
} from '@/app/actions/my-account';
import {
  getStudentAccountAction,
  updateStudentAccountAction,
} from '@/app/student/my-account/actions';
import { useDevIdentity } from '@/lib/devIdentity';
import Card from '@/components/Card';

export default function MyAccountContent() {
  const { customerIdOverride: wpUserIdOverride, isHydrated } = useDevIdentity();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notifications, setNotifications] = useState<NotificationPrefs | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAccount = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const [profileRes, prefsRes] = await Promise.all([
        getStudentAccountAction(wpUserIdOverride ?? null),
        getNotificationPrefsAction(),
      ]);
      if (profileRes.success) setProfile(profileRes.profile);
      if (prefsRes.success) setNotifications(prefsRes.prefs);
      if (!profileRes.success) setMessage({ type: 'error', text: profileRes.error });
      if (!prefsRes.success) setMessage({ type: 'error', text: prefsRes.error });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isHydrated) return;
    loadAccount();
  }, [isHydrated, wpUserIdOverride]);

  const handleProfileSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!profile) return;
    const form = e.currentTarget;
    const formData = new FormData(form);
    const first_name = (formData.get('first_name') as string)?.trim() ?? '';
    const last_name = (formData.get('last_name') as string)?.trim() ?? '';
    const DOB = (formData.get('DOB') as string) || null;
    const email = (formData.get('email') as string)?.trim() ?? '';
    const phone_num = (formData.get('phone_num') as string)?.trim() ?? '';
    setSavingProfile(true);
    setMessage(null);
    try {
      const result = await updateStudentAccountAction(wpUserIdOverride ?? null, {
        first_name,
        last_name,
        DOB: DOB || null,
        email,
        phone_num,
      });
      if (result.success) {
        setProfile(result.profile);
        setMessage({
          type: 'success',
          text: result.warning
            ? `${result.warning} Profile data was updated.`
            : 'Profile updated',
        });
      } else {
        setMessage({ type: 'error', text: result.error });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleNotificationChange = async (
    key: keyof NotificationPrefs,
    checked: boolean
  ) => {
    if (!notifications) return;
    const prev = { ...notifications };
    setNotifications({ ...notifications, [key]: checked });
    const result = await updateNotificationPrefsAction({ [key]: checked });
    if (!result.success) {
      setNotifications(prev);
      setMessage({ type: 'error', text: result.error });
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);
    const current_password = (formData.get('current_password') as string) ?? '';
    const new_password = (formData.get('new_password') as string) ?? '';
    const confirm_password = (formData.get('confirm_password') as string) ?? '';
    if (new_password !== confirm_password) {
      setMessage({ type: 'error', text: 'New passwords do not match' });
      return;
    }
    if (new_password.length < 8) {
      setMessage({ type: 'error', text: 'New password must be at least 8 characters' });
      return;
    }
    setSavingPassword(true);
    setMessage(null);
    try {
      const result = await changePasswordAction(current_password, new_password);
      if (result.success) {
        setMessage({ type: 'success', text: 'Password updated' });
        form.reset();
      } else {
        setMessage({ type: 'error', text: result.error });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold text-letters">Account</h1>
        <div className="flex justify-center py-12 text-letters/80">Loading account...</div>
      </main>
    );
  }

  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold text-letters">Account</h1>
      {message && (
        <p
          className={`mt-2 text-sm ${message.type === 'success' ? 'text-green-600' : 'text-red-600'}`}
          role="alert"
        >
          {message.text}
        </p>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        {/* Profile card */}
        <Card>
        
          <h2 id="profile-heading" className="text-lg font-semibold text-letters">
            Profile photo &amp; info
          </h2>
          <div className="mt-4 flex flex-col items-center">
            {profile?.profile_photo ? (
              <img
                src={profile.profile_photo}
                alt=""
                className="mb-4 h-28 w-28 rounded-full object-cover"
              />
            ) : (
              <div className="mb-4 flex h-28 w-28 items-center justify-center rounded-full bg-secondary/20 text-4xl text-secondary">
                <HiOutlineUser />
              </div>
            )}
            <button
              type="button"
              className="flex items-center gap-2 text-sm text-secondary hover:underline"
            >
              <HiOutlineCamera className="size-4" />
              Change photo
            </button>
          </div>
          <form onSubmit={handleProfileSubmit} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-letters">First name</span>
              <div className="relative">
                <HiOutlineUser className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                <input
                  type="text"
                  name="first_name"
                  required
                  defaultValue={profile?.first_name}
                  placeholder="First name"
                  className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                />
              </div>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-letters">Last name</span>
              <div className="relative">
                <HiOutlineUser className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                <input
                  type="text"
                  name="last_name"
                  required
                  defaultValue={profile?.last_name}
                  placeholder="Last name"
                  className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                />
              </div>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-letters">Date of birth</span>
              <input
                type="date"
                name="DOB"
                defaultValue={profile?.DOB ?? ''}
                className="w-full rounded border border-secondary/20 bg-white py-2 px-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-letters">Email</span>
              <div className="relative">
                <HiOutlineEnvelope className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                <input
                  type="email"
                  name="email"
                  required
                  defaultValue={profile?.email}
                  placeholder="Email"
                  className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                />
              </div>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-letters">Phone number</span>
              <div className="relative">
                <HiOutlinePhone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                <input
                  type="tel"
                  name="phone_num"
                  defaultValue={profile?.phone_num ?? ''}
                  placeholder="Phone number"
                  className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                />
              </div>
            </label>
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full rounded bg-secondary py-2 font-medium text-cards hover:bg-secondary/90 disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save profile'}
            </button>
          </form>
        </Card>

        <div className="space-y-6">
          {/* Notifications card */}
          <Card
          >
            <h2 id="notifications-heading" className="text-lg font-semibold text-letters">
              Notifications
            </h2>
            <p className="mt-2 mb-4 text-sm text-letters/70">
              Choose what you want to be notified about.
            </p>
            <div className="flex flex-col gap-4">
              {(
                [
                  ['lesson_requests', 'Lesson requests'],
                  ['account_activity', 'Account activity'],
                  ['offers', 'Offers'],
                  ['newsletter', 'Newsletter'],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4"
                >
                  <span className="text-letters">{label}</span>
                  <label className="group relative inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={notifications?.[key] ?? false}
                      onChange={(e) =>
                        handleNotificationChange(key, e.target.checked)
                      }
                      className="peer sr-only"
                    />
                    <span className="relative inline-block h-6 w-11 shrink-0 rounded-full border border-secondary/20 bg-secondary/20 transition peer-focus-visible:ring-2 peer-focus-visible:ring-secondary/50 group-has-checked:bg-secondary">
                      <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition group-has-checked:translate-x-5" />
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </Card>

          {/* Change password card */}
          <Card

          >
            <h2 id="password-heading" className="text-lg font-semibold text-letters">
              Change password
            </h2>
            <form
              onSubmit={handlePasswordSubmit}
              className="mt-4 max-w-md space-y-4"
            >
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-letters">
                  Current password
                </span>
                <div className="relative">
                  <HiOutlineLockClosed className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                  <input
                    type="password"
                    name="current_password"
                    required
                    placeholder="Current password"
                    className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                  />
                </div>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-letters">
                  New password
                </span>
                <div className="relative">
                  <HiOutlineLockClosed className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                  <input
                    type="password"
                    name="new_password"
                    required
                    minLength={8}
                    placeholder="New password"
                    className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                  />
                </div>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-letters">
                  Confirm new password
                </span>
                <div className="relative">
                  <HiOutlineLockClosed className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-letters/50" />
                  <input
                    type="password"
                    name="confirm_password"
                    required
                    placeholder="Confirm new password"
                    className="w-full rounded border border-secondary/20 bg-white py-2 pl-10 pr-3 text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                  />
                </div>
              </label>
              <button
                type="submit"
                disabled={savingPassword}
                className="rounded bg-secondary py-2 px-4 font-medium text-cards hover:bg-secondary/90 disabled:opacity-50"
              >
                {savingPassword ? 'Updating...' : 'Change password'}
              </button>
            </form>
          </Card>
        </div>
      </div>
    </main>
  );
}
