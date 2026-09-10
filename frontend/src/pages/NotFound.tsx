import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-5xl font-semibold text-pine-600">404</p>
      <h1 className="mt-3 font-display text-xl font-semibold text-ink">This page does not exist</h1>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">
        The link may be out of date, or the item may have been deleted.
      </p>
      <Button asChild className="mt-6">
        <Link to="/dashboard">Back to the dashboard</Link>
      </Button>
    </div>
  );
}
