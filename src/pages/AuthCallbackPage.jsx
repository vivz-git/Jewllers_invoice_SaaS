import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../config/supabase.js';
import { AtharvEmblem } from '../components/brand/AtharvBrand.jsx';
import { Loader2, AlertCircle } from 'lucide-react';

/**
 * Parses query and hash fragments for OAuth errors and tokens.
 */
function parseAuthRedirect() {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

  const error = searchParams.get('error') || hashParams.get('error');
  const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
  const errorDescription =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('message') ||
    hashParams.get('message');

  return {
    error,
    errorCode,
    errorDescription,
  };
}

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let isMounted = true;
    let timeoutId;

    const processAuth = async () => {
      // 1. Check for provider errors in URL query or hash
      const { error, errorCode, errorDescription } = parseAuthRedirect();

      if (error || errorCode) {
        let friendlyMessage = 'Google sign-in could not be completed.';
        if (
          error === 'access_denied' ||
          errorCode === 'access_denied' ||
          (errorDescription && errorDescription.toLowerCase().includes('denied'))
        ) {
          friendlyMessage = 'Google sign-in was canceled or access was denied.';
        } else if (errorDescription) {
          friendlyMessage = decodeURIComponent(errorDescription.replace(/\+/g, ' '));
        }

        if (isMounted) {
          navigate('/login', { state: { error: friendlyMessage }, replace: true });
        }
        return;
      }

      // 2. Helper to route user based on their profile status
      const routeUser = async (user) => {
        try {
          // Check if user already has an established showroom profile
          const { data: profile, error: profErr } = await supabase
            .from('profiles')
            .select('id, business_name')
            .eq('user_id', user.id)
            .maybeSingle();

          if (profErr) {
            console.warn('Could not inspect profile on OAuth callback:', profErr.message);
          }

          if (!profile || !profile.business_name) {
            // New user or incomplete profile -> redirect to profile setup
            navigate('/profile', { replace: true });
          } else {
            // Existing user with configured showroom -> direct to dashboard
            navigate('/dashboard', { replace: true });
          }
        } catch (err) {
          console.error('Error during post-auth routing:', err);
          navigate('/dashboard', { replace: true });
        }
      };

      // 3. Check if session already exists
      try {
        const {
          data: { session },
          error: sessErr,
        } = await supabase.auth.getSession();

        if (sessErr) {
          throw sessErr;
        }

        if (session?.user) {
          await routeUser(session.user);
          return;
        }
      } catch (err) {
        console.error('Error checking session on callback:', err);
      }

      // 4. Subscribe to onAuthStateChange to capture asynchronous exchange
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user && isMounted) {
          clearTimeout(timeoutId);
          await routeUser(session.user);
        }
      });

      // 5. Fallback safety timer if no session is negotiated within 6 seconds
      timeoutId = setTimeout(() => {
        if (isMounted) {
          subscription.unsubscribe();
          navigate('/login', {
            state: {
              error: 'Authentication timed out. Please try signing in again.',
            },
            replace: true,
          });
        }
      }, 6000);

      return () => {
        clearTimeout(timeoutId);
        subscription.unsubscribe();
      };
    };

    processAuth().catch((err) => {
      console.error('Unexpected auth callback error:', err);
      if (isMounted) {
        setErrorMessage(err.message || 'Authentication error.');
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [navigate]);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--jd-background)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
        fontFamily: "'Manrope', system-ui, sans-serif",
      }}
    >
      <div style={{ marginBottom: '20px' }}>
        <AtharvEmblem size={48} />
      </div>

      {errorMessage ? (
        <div
          className="jd-alert jd-alert-error"
          style={{ maxWidth: '400px', width: '100%' }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>{errorMessage}</span>
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <Loader2
            size={28}
            style={{
              color: 'var(--jd-brass)',
              animation: 'jd-spin 0.7s linear infinite',
            }}
          />
          <p
            style={{
              fontSize: '14px',
              fontWeight: 600,
              color: 'var(--jd-text)',
            }}
          >
            Authenticating your showroom account…
          </p>
          <p
            style={{
              fontSize: '12px',
              color: 'var(--jd-text-muted)',
            }}
          >
            Please wait while we secure your session.
          </p>
        </div>
      )}
    </div>
  );
}
