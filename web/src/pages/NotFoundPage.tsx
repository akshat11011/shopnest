import { Link } from 'react-router';
import { Empty } from '../components/ui';

export function NotFound() {
  return (
    <Empty emoji="🧭" title="Page not found">
      <Link to="/" className="btn-primary">
        Go home
      </Link>
    </Empty>
  );
}
