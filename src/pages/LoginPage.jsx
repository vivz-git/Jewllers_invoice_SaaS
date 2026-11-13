import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { AtharvLogoLockup } from '../components/brand/AtharvBrand.jsx';
import { GoogleSignInButton, AuthDivider } from '../components/auth/GoogleSignInButton.jsx';
import { Loader2, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const { signIn, signInWithGoogle, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    // 1. Display error passed in navigation state (e.g. from OAuth callback)
    if (location.state?.error) {
      setError(location.state.error);
    }

    // 2. Also check URL search or hash parameters for OAuth provider errors
    const searchParams = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const urlError = searchParams.get('error') || hashParams.get('error');
    const urlDesc = searchParams.get('error_description') || hashParams.get('error_description');

    if (urlError) {
      if (urlError === 'access_denied') {
        setError('Google sign-in was canceled or access was denied.');
      } else if (urlDesc) {
        setError(decodeURIComponent(urlDesc.replace(/\+/g, ' ')));
      } else {
        setError('Google authentication failed. Please try again.');
      }
    }
  }, [location]);

  useEffect(() => {
    if (user) {
      const from = location.state?.from?.pathname || '/dashboard';
      navigate(from, { replace: true });
    }
  }, [user, navigate, location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) { setError('Please provide both email and password.'); return; }
    try {
      setLoading(true);
      await signIn({ email, password });
      navigate('/dashboard');
    } catch (err) {
      console.error('Sign in error:', err);
      setError(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    try {
      setGoogleLoading(true);
      await signInWithGoogle();
      // Browser will redirect to Google OAuth flow
    } catch (err) {
      console.error('Google sign in error:', err);
      setError(err.message || 'Failed to initiate Google sign in. Please try again.');
      setGoogleLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--jd-background)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 16px' }}>
      {/* Brand Header: Full Approved Logo Lockup */}
      <div style={{ textAlign: 'center', marginBottom: '28px' }}>
        <AtharvLogoLockup size="large" theme="light" />
      </div>

      {/* Card */}
      <div className="jd-card" style={{ width: '100%', maxWidth: '400px', padding: '32px 28px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--jd-text)', marginBottom: '18px' }}>
          Sign in to your showroom
        </h2>

        {error && (
          <div className="jd-alert jd-alert-error" style={{ marginBottom: '16px' }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{error}</span>
          </div>
        )}

        {/* Google OAuth Button */}
        <GoogleSignInButton
          onClick={handleGoogleSignIn}
          loading={googleLoading}
          disabled={loading || googleLoading}
          text="Continue with Google"
        />

        {/* Divider */}
        <AuthDivider text="Or continue with email" />

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label className="jd-label" htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              required
              disabled={loading || googleLoading}
              className="jd-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="jd-label" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              required
              disabled={loading || googleLoading}
              className="jd-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
          <button
            type="submit"
            disabled={loading || googleLoading}
            className="jd-btn jd-btn-primary"
            style={{ marginTop: '4px', width: '100%' }}
          >
            {loading ? <><Loader2 size={15} className="animate-spin" /> Signing in…</> : 'Sign in'}
          </button>
        </form>

        <p style={{ marginTop: '20px', fontSize: '12.5px', color: 'var(--jd-text-secondary)', textAlign: 'center' }}>
          No account?{' '}
          <Link to="/signup" style={{ color: 'var(--jd-forest)', fontWeight: 600, textDecoration: 'none' }}>
            Create one
          </Link>
        </p>
      </div>

      <p style={{ marginTop: '28px', fontSize: '11px', color: 'var(--jd-text-muted)', textAlign: 'center' }}>
        © {new Date().getFullYear()} Atharv Alankar — Jewellery Billing &amp; Business Desk
      </p>
    </div>
  );
}
