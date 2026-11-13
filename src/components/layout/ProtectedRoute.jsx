import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { Loader2 } from 'lucide-react';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--jd-background)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
        <Loader2 size={26} style={{ color: 'var(--jd-brass)', animation: 'jd-spin 0.7s linear infinite', marginBottom: 10 }} />
        <p style={{ fontSize: '13px', color: 'var(--jd-text-secondary)', fontFamily: "'Manrope', system-ui, sans-serif" }}>
          Loading Atharv Alankar…
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
