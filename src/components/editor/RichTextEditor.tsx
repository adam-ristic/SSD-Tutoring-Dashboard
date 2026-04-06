'use client';

import { useEffect, useRef } from 'react';
import Card from '@/components/Card';

interface RichTextEditorProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  description?: string;
  placeholder?: string;
}

export default function RichTextEditor({
  label,
  value,
  onChange,
  description,
  placeholder,
}: RichTextEditorProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    if (ref.current.value !== (value || '')) {
      ref.current.value = value || '';
    }
  }, [value]);

  return (
    <Card padding="md" className="space-y-2">
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-letters">{label}</label>
        {description && (
          <p className="text-xs text-letters/70">{description}</p>
        )}
      </div>
      <textarea
        ref={ref}
        defaultValue={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-[120px] w-full resize-y rounded border border-secondary/30 bg-background px-3 py-2 text-sm text-letters focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
      />
    </Card>
  );
}


