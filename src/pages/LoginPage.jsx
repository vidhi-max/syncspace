import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../api/client';
import { Button, Input, Logo } from '../components/ui';

const DEMO_ACCOUNTS = [
  { label: 'Owner · Maya', email: 'maya@syncspace.dev', role: 'Owner' },
  { label: 'Admin · Arjun', email: 'arjun@syncspace.dev', role: 'Admin' },
  { label: 'Member · Priya', email: 'priya@syncspace.dev', role: 'Member' },
  { label: 'Viewer · Dev', email: 'dev@syncspace.dev', role: 'Viewer' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const destination = location.state?.from?.pathname || '/dashboard';

  const doLogin = async (targetEmail, targetPassword) => {
    setLoading(true);
    try {
      await login(targetEmail, targetPassword);
      toast.success('Welcome back to SyncSpace.');
      navigate(destination, { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    doLogin(email, password);
  };

  return (
    <div className="min-h-screen bg-app flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex justify-center">
            <Logo size="lg" />
          </Link>
          <h1 className="font-display text-2xl font-bold text-ink">Sign in to your workspace</h1>
          <p className="text-sm text-ink-muted">One workspace. One team. Infinite possibilities.</p>
        </div>

        <div className="surface-card p-6 sm:p-7 shadow-soft space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Work email"
              name="email"
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            <div className="space-y-1">
              <Input
                label="Password"
                name="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <div className="flex justify-end">
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Sign in
            </Button>
          </form>

          <div className="pt-4 border-t border-line space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted text-center">
              Quick demo sign-in (Password123!)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acct.email);
                    setPassword('Password123!');
                    doLogin(acct.email, 'Password123!');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-line bg-subtle hover:bg-hover text-xs font-medium text-ink transition-colors text-left truncate"
                >
                  {acct.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-center text-sm text-ink-secondary">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-brand hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
