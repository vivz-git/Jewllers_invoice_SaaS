import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { AtharvSidebarBrand, AtharvEmblem } from '../brand/AtharvBrand.jsx';
import {
  LayoutDashboard,
  Gem,
  FileText,
  Users,
  Settings,
  LogOut,
  Menu,
} from 'lucide-react';

const NAV_LINKS = [
  { label: 'Dashboard',        path: '/dashboard', icon: LayoutDashboard },
  { label: 'New Bill',         path: '/billing',   icon: Gem              },
  { label: 'Invoices',         path: '/invoices',  icon: FileText         },
  { label: 'Customers',        path: '/clients',   icon: Users            },
  { label: 'Business Profile', path: '/profile',   icon: Settings         },
];

function Sidebar({ open, onClose }) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try { await signOut(); navigate('/login'); } catch (e) { console.error(e); }
  };

  return (
    <>
      {/* Overlay for mobile */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`jd-sidebar${open ? ' open' : ''}`}
        aria-label="Main navigation"
      >
        {/* Brand Header */}
        <div style={{ padding: '20px 16px 16px' }}>
          <Link
            to="/dashboard"
            onClick={onClose}
            style={{ textDecoration: 'none', display: 'block' }}
          >
            <AtharvSidebarBrand />
          </Link>
        </div>

        {/* Divider */}
        <div style={{ height: '1px', background: 'rgba(255,255,255,0.1)', margin: '0 16px 10px' }} />

        {/* Nav Links */}
        <nav style={{ flex: 1 }}>
          {NAV_LINKS.map(({ label, path, icon: Icon }) => {
            const isActive = location.pathname.startsWith(path);
            return (
              <Link
                key={path}
                to={path}
                onClick={onClose}
                className={`jd-nav-item${isActive ? ' active' : ''}`}
              >
                <Icon size={16} strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div style={{ padding: '12px 8px 20px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          {user && (
            <div style={{ padding: '8px 16px 10px', fontSize: '11px', color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.email}
            </div>
          )}
          <button
            onClick={handleSignOut}
            className="jd-nav-item"
            style={{ width: 'calc(100% - 16px)', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
          >
            <LogOut size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="jd-app-layout">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="jd-main">
        {/* Mobile top bar */}
        <div className="jd-mobile-topbar">
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
            style={{ color: '#fff', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex' }}
          >
            <Menu size={22} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AtharvEmblem size={24} idPrefix="mob-topbar" />
            <span
              className="jd-serif"
              style={{ fontSize: '17px', fontWeight: 600, color: '#fff', letterSpacing: '0.01em' }}
            >
              Atharv Alankar
            </span>
          </div>
        </div>

        <main style={{ flex: 1, padding: '28px 32px' }} className="md:px-8 sm:px-5">
          <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
            <Outlet />
          </div>
        </main>

        <footer className="jd-app-footer no-print" style={{
          borderTop: '1px solid var(--jd-border)',
          padding: '16px 32px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: 'var(--jd-text-muted)',
        }}>
          <span>© {new Date().getFullYear()} Atharv Alankar — Jewellery Billing &amp; Business Desk</span>
          <span>Tax figures are for reference. Consult a qualified CA for compliance.</span>
        </footer>
      </div>
    </div>
  );
}
