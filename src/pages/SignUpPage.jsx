import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { AtharvLogoLockup } from '../components/brand/AtharvBrand.jsx';
import { GoogleSignInButton, AuthDivider } from '../components/auth/GoogleSignInButton.jsx';
import { Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function SignUpPage() {
  const { signUp, signInWithGoogle, user } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  React.useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    if (!email || !password) { setError('Please provide both email and password.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters long.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
    try {
      setLoading(true);
      const data = await signUp({ email, password });
      if (data.user && !data.session) {
        setSuccessMessage('Registration successful! Please check your email and click the confirmation link to activate your account.');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      console.error('Sign up error:', err);
      setError(err.message || 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setError('');
    setSuccessMessage('');
    try {
      setGoogleLoading(true);
      await signInWithGoogle();
      // Browser will redirect to Google OAuth flow
    } catch (err) {
      console.error('Google sign up error:', err);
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

      <div className="jd-card" style={{ width: '100%', maxWidth: '400px', padding: '32px 28px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--jd-text)', marginBottom: '18px' }}>
          Create your showroom account
        </h2>

        {error && (
          <div className="jd-alert jd-alert-error" style={{ marginBottom: '16px' }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="jd-alert jd-alert-success" style={{ marginBottom: '16px', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
              <div>
                <p style={{ fontWeight: 600, marginBottom: '4px' }}>Verification link sent</p>
                <p style={{ fontSize: '12px' }}>{successMessage}</p>
              </div>
            </div>
            <Link to="/login" style={{ color: 'var(--jd-success)', fontWeight: 600, fontSize: '12px', textDecoration: 'none', marginLeft: '26px' }}>
              Return to sign in →
            </Link>
          </div>
        )}

        {!successMessage && (
          <>
            {/* Google OAuth Button */}
            <GoogleSignInButton
              onClick={handleGoogleSignUp}
              loading={googleLoading}
              disabled={loading || googleLoading}
              text="Continue with Google"
            />

            {/* Divider */}
            <AuthDivider text="Or register with email" />

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className="jd-label" htmlFor="signup-email">Email address</label>
                <input
                  id="signup-email"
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
                <label className="jd-label" htmlFor="signup-password">Password (min 8 characters)</label>
                <input
                  id="signup-password"
                  type="password"
                  required
                  disabled={loading || googleLoading}
                  className="jd-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label className="jd-label" htmlFor="signup-confirm">Confirm password</label>
                <input
                  id="signup-confirm"
                  type="password"
                  required
                  disabled={loading || googleLoading}
                  className="jd-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              </div>
              <button
                type="submit"
                disabled={loading || googleLoading}
                className="jd-btn jd-btn-primary"
                style={{ marginTop: '4px', width: '100%' }}
              >
                {loading ? <><Loader2 size={15} className="animate-spin" /> Creating account…</> : 'Create account'}
              </button>
            </form>
          </>
        )}

        <p style={{ marginTop: '20px', fontSize: '12.5px', color: 'var(--jd-text-secondary)', textAlign: 'center' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--jd-forest)', fontWeight: 600, textDecoration: 'none' }}>
            Sign in
          </Link>
        </p>
      </div>

      <p style={{ marginTop: '28px', fontSize: '11px', color: 'var(--jd-text-muted)', textAlign: 'center' }}>
        © {new Date().getFullYear()} Atharv Alankar — Jewellery Billing &amp; Business Desk
      </p>
    </div>
  );
}
