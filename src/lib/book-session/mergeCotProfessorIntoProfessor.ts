import type { Professor } from '@/lib/book-session/types';

type CotProfessorLike = {
  about?: string | null;
  about_session?: string | null;
  background?: string | null;
  price?: number | null;
};

/**
 * Overlay COT professor fields onto the Amelia/mock Professor used on book-session pages.
 */
export function mergeCotProfessorIntoProfessor(
  professor: Professor,
  cot: CotProfessorLike | null
): Professor {
  if (!cot) return professor;
  const next: Professor = { ...professor };
  const about = cot.about?.trim();
  if (about) next.cotAboutHtml = about;
  const aboutSession = cot.about_session?.trim();
  if (aboutSession) next.cotAboutSessionHtml = aboutSession;
  const background = cot.background?.trim();
  if (background) next.cotBackgroundHtml = background;
  if (cot.price != null && Number.isFinite(Number(cot.price))) {
    next.price = `$${Number(cot.price)}/hr`;
  }
  return next;
}
