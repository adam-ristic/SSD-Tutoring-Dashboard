type HtmlBioSectionProps = {
  title: string;
  html: string;
};

/** COT rich-text fields (same pattern as professor my-account). */
export default function HtmlBioSection({ title, html }: HtmlBioSectionProps) {
  return (
    <section className="mb-8">
      <h3 className="mb-3 text-lg font-bold text-letters">{title}</h3>
      <div
        className="prose prose-sm max-w-none text-letters/90 [&_a]:text-secondary [&_ul]:list-disc [&_ol]:list-decimal"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </section>
  );
}
