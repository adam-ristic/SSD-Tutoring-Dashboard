'use client';

import { useEffect, useState } from 'react';
import Card from '@/components/Card';
import RichTextEditor from '@/components/editor/RichTextEditor';
import { useDevIdentity } from '@/lib/devIdentity';
import { HiOutlinePencilSquare } from 'react-icons/hi2';
import {
  getProfessorAccountAction,
  updateProfessorAccountAction,
} from '@/app/professor/my-account/actions';

type ProfessorAccountProfile = {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  profile_photo?: string | null;
  price?: number | null;
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
  wp_id?: number;
  amelia_id?: number | null;
};

export default function ProfessorMyAccountContent() {
  const { professorIdOverride, isHydrated } = useDevIdentity();
  const [profile, setProfile] = useState<ProfessorAccountProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [price, setPrice] = useState<string>('');
  const [about, setAbout] = useState<string>('');
  const [aboutSession, setAboutSession] = useState<string>('');
  const [background, setBackground] = useState<string>('');
  const [editingField, setEditingField] = useState<
    null | 'price' | 'about' | 'about_session' | 'background'
  >(null);

  useEffect(() => {
    if (!isHydrated) return;
    if (!professorIdOverride || professorIdOverride <= 0) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setMessage(null);
    getProfessorAccountAction(professorIdOverride, undefined).then((res) => {
      if (res.success) {
        setProfile(res.profile);
        setPrice(
          res.profile.price != null && Number.isFinite(res.profile.price)
            ? String(res.profile.price)
            : ''
        );
        setAbout(res.profile.about ?? '');
        setAboutSession(res.profile.about_session ?? '');
        setBackground(res.profile.background ?? '');
      } else {
        setMessage({ type: 'error', text: res.error });
      }
      setLoading(false);
    });
  }, [isHydrated, professorIdOverride]);

  const handleSave = async () => {
    if (!professorIdOverride || professorIdOverride <= 0) {
      setMessage({ type: 'error', text: 'Select a professor in dev identity to edit profile.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const numericPrice =
        price.trim() === '' ? null : Number.isFinite(Number(price)) ? Number(price) : null;
      const res = await updateProfessorAccountAction(professorIdOverride, {
        price: numericPrice,
        about,
        about_session: aboutSession,
        background,
      });
      if (res.success) {
        setProfile(res.profile);
        setMessage({ type: 'success', text: 'Teaching profile updated.' });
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
        <h1 className="text-xl font-semibold text-letters">Professor account</h1>
        <div className="flex justify-center py-12 text-letters/80">
          Loading professor account...
        </div>
      </main>
    );
  }

  if (!professorIdOverride || professorIdOverride <= 0) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold text-letters">Professor account</h1>
        <p className="mt-4 text-sm text-letters/70">
          In development, set a professor id in the header dev identity switcher to edit your
          teaching profile.
        </p>
      </main>
    );
  }

  const wpId = (profile as any)?.wp_id as number | undefined;
  const ameliaId = (profile as any)?.amelia_id as number | undefined | null;

  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold text-letters">Professor account</h1>
      {message && (
        <p
          className={`mt-2 text-sm ${
            message.type === 'success' ? 'text-green-600' : 'text-red-600'
          }`}
          role="alert"
        >
          {message.text}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <h2 className="text-lg font-semibold text-letters">Public profile</h2>
          <p className="mt-2 text-sm text-letters/70">
            These details are shown to students on your booking pages.
          </p>

          <div className="mt-4 flex flex-col items-center">
            {profile?.profile_photo ? (
              <img
                src={profile.profile_photo}
                alt=""
                className="mb-4 h-28 w-28 rounded-full object-cover"
              />
            ) : (
              <div className="mb-4 flex h-28 w-28 items-center justify-center rounded-full bg-secondary/20 text-2xl font-semibold text-secondary">
                {(profile?.first_name?.[0] ?? '?').toUpperCase()}
              </div>
            )}
          </div>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-xs text-letters/70">
              <div>
                <p className="font-medium">WordPress ID</p>
                <p className="mt-0.5 text-sm text-letters/80">
                  {wpId ?? professorIdOverride}
                </p>
              </div>
              <div>
                <p className="font-medium">Amelia ID</p>
                <p className="mt-0.5 text-sm text-letters/80">
                  {ameliaId != null ? ameliaId : '(not linked)'}
                </p>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-letters">
                Display name
              </label>
              <p className="text-sm text-letters/80">
                {profile
                  ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
                    '(name not set)'
                  : '(name not set)'}
              </p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-letters">Email</label>
              <p className="text-sm text-letters/80">
                {profile?.email || '(email not set)'}
              </p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-letters">
                Hourly price (CAD)
              </label>
              <div className="flex items-center justify-between gap-2">
                {editingField === 'price' ? (
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded border border-secondary/20 bg-white py-2 px-3 text-sm text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
                    placeholder="e.g. 45"
                  />
                ) : (
                  <p className="text-sm text-letters/80">
                    {price !== '' ? `$${price} / hour` : '(not set)'}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setEditingField((prev) => (prev === 'price' ? null : 'price'))
                  }
                  className="inline-flex items-center rounded-full border border-secondary/30 p-1 text-secondary hover:bg-secondary/10"
                  aria-label="Edit price"
                >
                  <HiOutlinePencilSquare className="size-4" />
                </button>
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-letters">About you</p>
                <p className="text-xs text-letters/70">
                  Short bio that appears on your profile.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingField((prev) => (prev === 'about' ? null : 'about'))
                }
                className="inline-flex items-center rounded-full border border-secondary/30 p-1 text-secondary hover:bg-secondary/10"
                aria-label="Edit about you"
              >
                <HiOutlinePencilSquare className="size-4" />
              </button>
            </div>
            {editingField === 'about' ? (
              <RichTextEditor
                label=""
                description=""
                value={about}
                onChange={setAbout}
                placeholder="Describe your experience and what you teach..."
              />
            ) : (
              <div className="rounded-lg border border-secondary/20 bg-background px-3 py-2 text-sm text-letters/80">
                {about ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: about }}
                  />
                ) : (
                  <span className="text-letters/60">(no content yet)</span>
                )}
              </div>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-letters">About your sessions</p>
                <p className="text-xs text-letters/70">
                  Explain what students can expect from a typical session.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingField((prev) =>
                    prev === 'about_session' ? null : 'about_session'
                  )
                }
                className="inline-flex items-center rounded-full border border-secondary/30 p-1 text-secondary hover:bg-secondary/10"
                aria-label="Edit about your sessions"
              >
                <HiOutlinePencilSquare className="size-4" />
              </button>
            </div>
            {editingField === 'about_session' ? (
              <RichTextEditor
                label=""
                description=""
                value={aboutSession}
                onChange={setAboutSession}
                placeholder="Explain how you structure sessions, expectations, and preparation..."
              />
            ) : (
              <div className="rounded-lg border border-secondary/20 bg-background px-3 py-2 text-sm text-letters/80">
                {aboutSession ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: aboutSession }}
                  />
                ) : (
                  <span className="text-letters/60">(no content yet)</span>
                )}
              </div>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-letters">Background</p>
                <p className="text-xs text-letters/70">
                  Education, certifications, and professional background.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingField((prev) =>
                    prev === 'background' ? null : 'background'
                  )
                }
                className="inline-flex items-center rounded-full border border-secondary/30 p-1 text-secondary hover:bg-secondary/10"
                aria-label="Edit background"
              >
                <HiOutlinePencilSquare className="size-4" />
              </button>
            </div>
            {editingField === 'background' ? (
              <RichTextEditor
                label=""
                description=""
                value={background}
                onChange={setBackground}
                placeholder="Share your education, certifications, and relevant background..."
              />
            ) : (
              <div className="rounded-lg border border-secondary/20 bg-background px-3 py-2 text-sm text-letters/80">
                {background ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: background }}
                  />
                ) : (
                  <span className="text-letters/60">(no content yet)</span>
                )}
              </div>
            )}
          </section>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded bg-secondary py-2 px-4 text-sm font-medium text-cards hover:bg-secondary/90 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save teaching profile'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}


