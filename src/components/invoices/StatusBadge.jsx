import React from 'react';

const BADGE_CONFIG = {
  paid:            { label: 'Paid',           cls: 'jd-badge jd-badge-paid'    },
  issued:          { label: 'Issued',         cls: 'jd-badge jd-badge-issued'  },
  partially_paid:  { label: 'Partial',        cls: 'jd-badge jd-badge-partial' },
  sent:            { label: 'Sent',           cls: 'jd-badge jd-badge-sent'    },
  draft:           { label: 'Draft',          cls: 'jd-badge jd-badge-draft'   },
  overdue:         { label: 'Overdue',        cls: 'jd-badge jd-badge-overdue' },
};

export default function StatusBadge({ status, isOverdue }) {
  const key = isOverdue ? 'overdue' : (status || 'draft');
  const config = BADGE_CONFIG[key] || BADGE_CONFIG.draft;
  return <span className={config.cls}>{config.label}</span>;
}
