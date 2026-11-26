import React from 'react';

/**
 * Atharv Alankar — Official Brand Emblem & Logo Lockup
 * Recreates the approved luxury gold emblem from brand reference media_1794215984110_e70da5e5.jpg
 */

export function AtharvEmblem({ size = 36, className = '', idPrefix = 'ath' }) {
  const gradId = `${idPrefix}-gold`;
  const gradLightId = `${idPrefix}-gold-light`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Atharv Alankar Emblem"
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#F5DFAB" />
          <stop offset="25%" stopColor="#DFB76C" />
          <stop offset="60%" stopColor="#FFE7B5" />
          <stop offset="85%" stopColor="#B38B3F" />
          <stop offset="100%" stopColor="#8A6726" />
        </linearGradient>
        <linearGradient id={gradLightId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF5" />
          <stop offset="50%" stopColor="#FFE1A0" />
          <stop offset="100%" stopColor="#C59E52" />
        </linearGradient>
      </defs>

      {/* 4-Pointed Apex Star */}
      <path
        d="M50 3 C50 8 47.5 10.5 42 10.5 C47.5 10.5 50 13 50 18 C50 13 52.5 10.5 58 10.5 C52.5 10.5 50 8 50 3 Z"
        fill={`url(#${gradLightId})`}
      />
      <circle cx="50" cy="10.5" r="1.3" fill="#FFFDF8" />

      {/* Letter 'A' — Slender Left Leg with Base Serif */}
      <path
        d="M48 17 L45.5 23 L28 69 L22 70 C19 70.5 17 71 16 73.5 L16 75 L33 75 L33 73.5 C31 71 28.5 70.5 27 70 L34.5 50.5 L47 17 Z"
        fill={`url(#${gradId})`}
      />

      {/* Letter 'A' — Broad Right Leg with Flared Foot Serif */}
      <path
        d="M47 17 L53.5 17 L73.5 68 C75.5 72 78 72.5 81.5 73 L81.5 75 L62 75 L62 73.5 C65.5 72.5 67 71.5 65.5 68 L59.5 54 L47 17 Z"
        fill={`url(#${gradId})`}
      />

      {/* Sweeping Crescent / Orbital Arc across left leg */}
      <path
        d="M14.5 63 C20.5 45 34 33.5 50 33.5 C53.5 33.5 56 34.2 58 35.2 C52 37.2 42.5 42 33.5 51.5 C27.5 58 21 64.5 15 69 C14.3 67 14.3 65 14.5 63 Z"
        fill={`url(#${gradId})`}
      />

      {/* Faceted Gemstone / Brilliant Diamond in Arch */}
      {/* Top table */}
      <polygon points="44,48 56,48 53,52 47,52" fill="#FFF2CE" />
      {/* Crown corners */}
      <polygon points="44,48 47,52 41,52" fill="#DFB76C" />
      <polygon points="56,48 59,52 53,52" fill="#DFB76C" />
      {/* Lower facets meeting at bottom culet point */}
      <polygon points="41,52 47,52 50,65" fill="#C59E52" />
      <polygon points="47,52 53,52 50,65" fill="#FFEBB8" />
      <polygon points="53,52 59,52 50,65" fill="#A88034" />

      {/* Fine inner facet highlights */}
      <line x1="41" y1="52" x2="59" y2="52" stroke="#FFF7D6" strokeWidth="0.6" />
      <line x1="47" y1="52" x2="50" y2="65" stroke="#FFF7D6" strokeWidth="0.5" opacity="0.8" />
      <line x1="53" y1="52" x2="50" y2="65" stroke="#FFF7D6" strokeWidth="0.5" opacity="0.8" />
    </svg>
  );
}

/**
 * Full Atharv Alankar Logo Lockup with Gold Emblem, High-contrast Serif Wordmark & Flanked Tagline
 */
export function AtharvLogoLockup({
  theme = 'light', // 'light' (on ivory) | 'dark' (on forest green)
  size = 'large',  // 'large' | 'compact'
  className = '',
}) {
  const isDark = theme === 'dark';
  const textColor = isDark ? '#FFFFFF' : 'var(--jd-text)';
  const subtitleColor = isDark ? 'rgba(255,255,255,0.72)' : 'var(--jd-text-secondary)';
  const ruleColor = 'var(--jd-brass)';

  const emblemSize = size === 'large' ? 72 : 44;
  const titleFontSize = size === 'large' ? '34px' : '22px';
  const subtitleFontSize = size === 'large' ? '10px' : '8.5px';
  const ruleWidth = size === 'large' ? 44 : 26;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        userSelect: 'none',
      }}
    >
      <AtharvEmblem size={emblemSize} idPrefix={`lockup-${theme}-${size}`} />

      {/* Wordmark */}
      <div
        className="jd-serif"
        style={{
          fontSize: titleFontSize,
          fontWeight: 600,
          color: textColor,
          letterSpacing: '0.02em',
          lineHeight: 1.15,
          marginTop: size === 'large' ? '12px' : '6px',
        }}
      >
        Atharv Alankar
      </div>

      {/* Tagline with flanking tapered gold rules */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: size === 'large' ? '12px' : '8px',
          marginTop: size === 'large' ? '8px' : '4px',
        }}
      >
        {/* Left rule */}
        <svg width={ruleWidth} height="2" viewBox={`0 0 ${ruleWidth} 2`} fill="none">
          <line x1="0" y1="1" x2={ruleWidth} y2="1" stroke={ruleColor} strokeWidth="1.2" strokeLinecap="round" />
        </svg>

        <span
          style={{
            fontSize: subtitleFontSize,
            fontWeight: 700,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: subtitleColor,
            fontFamily: "'Manrope', system-ui, sans-serif",
            whiteSpace: 'nowrap',
          }}
        >
          Jewellery Billing &amp; Business Desk
        </span>

        {/* Right rule */}
        <svg width={ruleWidth} height="2" viewBox={`0 0 ${ruleWidth} 2`} fill="none">
          <line x1="0" y1="1" x2={ruleWidth} y2="1" stroke={ruleColor} strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Compact Sidebar & Topbar Brand Header
 */
export function AtharvSidebarBrand({ collapsed = false }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <AtharvEmblem size={30} idPrefix="sidebar-brand" />
      {!collapsed && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            className="jd-serif"
            style={{
              fontSize: '16.5px',
              fontWeight: 600,
              color: '#FFFFFF',
              letterSpacing: '0.01em',
              lineHeight: 1.15,
            }}
          >
            Atharv Alankar
          </div>
          <div
            style={{
              fontSize: '8.5px',
              color: 'rgba(255,255,255,0.5)',
              letterSpacing: '0.09em',
              textTransform: 'uppercase',
              fontWeight: 600,
              marginTop: '1px',
              whiteSpace: 'nowrap',
            }}
          >
            Jewellery Desk
          </div>
        </div>
      )}
    </div>
  );
}
