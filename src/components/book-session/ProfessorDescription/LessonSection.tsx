type LessonSectionProps = {
  content: string;
};

export default function LessonSection({ content }: LessonSectionProps) {
  return (
    <section className="mb-8">
      <h3 className="mb-3 text-lg font-bold text-letters">About the lessons</h3>
      <div className="prose prose-sm max-w-none text-letters/90">
        {content.split('\n\n').map((para, i) => (
          <p key={i} className="mb-3 last:mb-0">
            {para}
          </p>
        ))}
      </div>
    </section>
  );
}
