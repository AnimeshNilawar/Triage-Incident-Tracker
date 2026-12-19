import { useAuth } from '../context/AuthContext';

// Placeholder until the role-based dashboard arrives in Phase 6.
export default function DashboardPage() {
  const { user } = useAuth();
  return (
    <section>
      <h1>Welcome, {user.name}</h1>
      <p className="muted">Your dashboard will show your teams and incidents here.</p>
    </section>
  );
}
