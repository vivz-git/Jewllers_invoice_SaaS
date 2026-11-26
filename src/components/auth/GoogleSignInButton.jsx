import React from 'react';
import { Loader2 } from 'lucide-react';

export function GoogleIcon({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3h3.86c2.26-2.09 3.68-5.17 3.68-9.09z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.37 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  onClick,
  loading = false,
  disabled = false,
  text = 'Continue with Google',
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={text}
      style={{
        width: '100%',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        padding: '10px 16px',
        background: 'var(--jd-surface)',
        border: '1px solid var(--jd-border)',
        borderRadius: 'var(--jd-radius-md)',
        color: 'var(--jd-text)',
        fontSize: '13.5px',
        fontWeight: 600,
        fontFamily: "'Manrope', system-ui, sans-serif",
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled || loading ? 0.65 : 1,
        transition: 'background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
      }}
      onMouseEnter={(e) => {
        if (!disabled && !loading) {
          e.currentTarget.style.backgroundColor = 'var(--jd-surface-secondary)';
          e.currentTarget.style.borderColor = 'var(--jd-brass)';
        }
      }}
      onMouseLeave={(e) => {
        if (!disabled && !loading) {
          e.currentTarget.style.backgroundColor = 'var(--jd-surface)';
          e.currentTarget.style.borderColor = 'var(--jd-border)';
        }
      }}
    >
      {loading ? (
        <>
          <Loader2 size={16} style={{ animation: 'jd-spin 0.7s linear infinite', color: 'var(--jd-brass)' }} />
          <span>Connecting to Google…</span>
        </>
      ) : (
        <>
          <GoogleIcon size={18} />
          <span>{text}</span>
        </>
      )}
    </button>
  );
}

export function AuthDivider({ text = 'Or continue with email' }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        margin: '18px 0',
        gap: '12px',
      }}
      role="separator"
      aria-label={text}
    >
      <div style={{ flex: 1, height: '1px', background: 'var(--jd-border)' }} />
      <span
        style={{
          fontSize: '11px',
          color: 'var(--jd-text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          fontWeight: 600,
          whiteSpace: 'nowrap',
          fontFamily: "'Manrope', system-ui, sans-serif",
        }}
      >
        {text}
      </span>
      <div style={{ flex: 1, height: '1px', background: 'var(--jd-border)' }} />
    </div>
  );
}
