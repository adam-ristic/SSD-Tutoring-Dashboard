import Card from '@/components/Card';

interface ToastProps {
  type: 'success' | 'error';
  text: string;
}

export default function Toast({ type, text }: ToastProps) {
  return (
    <Card
      padding="md"
      className={`mb-4 ${
        type === 'success'
          ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950/30 dark:text-green-200'
          : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200'
      }`}
    >
      <p role="alert" className="text-sm">
        {text}
      </p>
    </Card>
  );
}
