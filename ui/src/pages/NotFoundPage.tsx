import { Link } from 'react-router-dom';
import { EmptyState, PageHeader } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState title="Nothing here" text="The page you asked for is not in this menu." icon="about" />
      <p><Link to="/">Back to the overview</Link></p>
    </>
  );
}
