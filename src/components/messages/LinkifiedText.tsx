'use client';

import LinkifyIt from 'linkify-it';

const linkify = new LinkifyIt();

interface LinkifiedTextProps {
  text: string;
  className?: string;
}

/**
 * Renders a string of text with URLs converted to clickable anchor elements.
 * Safe: builds React elements, no dangerouslySetInnerHTML.
 */
export default function LinkifiedText({ text, className }: LinkifiedTextProps) {
  const matches = linkify.match(text);

  if (!matches) {
    return <span className={className}>{text}</span>;
  }

  const elements: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const match of matches) {
    // Text before the link
    if (match.index > lastIndex) {
      elements.push(
        <span key={`text-${lastIndex}`}>{text.slice(lastIndex, match.index)}</span>
      );
    }

    elements.push(
      <a
        key={`link-${match.index}`}
        href={match.url}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 opacity-90 hover:opacity-100 break-all"
        onClick={(e) => e.stopPropagation()}
      >
        {match.text}
      </a>
    );

    lastIndex = match.lastIndex;
  }

  // Remaining text after last link
  if (lastIndex < text.length) {
    elements.push(<span key={`text-end`}>{text.slice(lastIndex)}</span>);
  }

  return <span className={className}>{elements}</span>;
}
