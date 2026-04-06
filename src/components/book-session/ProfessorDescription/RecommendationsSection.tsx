import type { Review } from '@/lib/book-session/types';

export interface RecommendationsSectionProps {
  reviews: Review[];
}

export default function RecommendationsSection({ reviews }: RecommendationsSectionProps) {
  if (reviews.length === 0) return null;

  return (
    <section>
      <h3 className="mb-4 text-lg font-bold text-letters">Recommendations</h3>
      <ul className="space-y-4">
        {reviews.map((review) => (
          <li
            key={review.id}
            className="flex gap-4 rounded-lg border border-secondary/20 bg-secondary/5 p-4"
          >
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-cards text-lg font-semibold"
              aria-hidden
            >
              {review.authorInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-letters">{review.authorName}</p>
              <p className="mt-1 text-sm text-letters/80">{review.content}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
