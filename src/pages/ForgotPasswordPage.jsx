import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { Button, Input, Logo } from '../components/ui';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
      if (data.data?.resetPreviewUrl) {
        setPreviewUrl(data.data.resetPreviewUrl);
      }
      toast.success('Reset instructions generated.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-app flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex justify-center">
            <Logo size="lg" />
          </Link>
          <h1 className="font-display text-2xl font-bold text-ink">Reset your password</h1>
          <p className="text-sm text-ink-muted">
            Enter your account email to receive a secure reset link.
          </p>
        </div>

        <div className="surface-card p-6 shadow-soft space-y-4">
          {sent ? (
            <div className="space-y-4 text-sm text-ink-secondary">
              <p>
                If an account exists for <strong className="text-ink">{email}</strong>, a
                password reset link has been issued. It expires in 30 minutes.
              </p>
              {previewUrl && (
                <div className="p-3 rounded-lg bg-brand-soft border border-brand/20 text-xs space-y-1.5">
                  <p className="font-semibold text-brand">Development preview link</p>
                  <a
                    href={previewUrl}
                    className="block break-all underline text-ink"
                  >
                    {previewUrl}
                  </a>
                </div>
              )}
              <Link to="/login" className="block">
                <Button variant="secondary" className="w-full">
                  Back to sign in
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Email address"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                Send reset link
              </Button>
            </form>
          )}
        </div>

        <p className="text-center text-sm text-ink-secondary">
          Remembered it?{' '}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
