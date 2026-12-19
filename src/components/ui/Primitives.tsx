import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Shield,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ReportStatus, RiskLevel, Verdict } from '../../../shared/types.ts';

export function BrandMark({
  compact = false,
  size = 'sidebar',
}: {
  compact?: boolean;
  size?: 'sidebar' | 'hero';
}) {
  const isHero = size === 'hero';
  return (
    <div className="flex items-center gap-3 shrink-0">
      <div
        className={`relative flex items-center justify-center rounded-xl bg-gradient-to-br from-[#38BDF8]/30 via-[#8B5CF6]/35 to-[#C084FC]/30 border border-[#7DD3FC]/40 shadow-[0_0_24px_rgba(56,189,248,0.22)] shrink-0 ${
          isHero ? 'h-12 w-12' : 'h-9 w-9'
        }`}
      >
        <Shield className={`${isHero ? 'h-6 w-6' : 'h-5 w-5'} text-[#7DD3FC]`} strokeWidth={2.2} />
      </div>
      {!compact && (
        <div className="leading-tight min-w-0">
          <div
            className={`font-display font-extrabold tracking-tight bg-gradient-to-r from-white via-[#7DD3FC] to-[#D8B4FE] bg-clip-text text-transparent ${
              isHero ? 'text-xl xl:text-2xl' : 'text-[14px]'
            }`}
          >
            {isHero
              ? 'PhishDesk – Aditya Campus Shield'
              : 'PhishDesk · Campus Shield'}
          </div>
          <div
            className={`font-medium text-[#C4B5E8] mt-0.5 ${
              isHero ? 'text-xs tracking-wide' : 'text-[10.5px] leading-snug'
            }`}
          >
            {isHero
              ? 'Multi-Campus Cybersecurity & Anti-Phishing Defense Platform'
              : 'Aditya Degree Colleges · AP & TS'}
          </div>
        </div>
      )}
    </div>
  );
}

// Clean unboxed icon + text status label (never pill enclosures, never hue-only)
export function StatusText({ status }: { status: ReportStatus | string }) {
  let Icon = Clock;
  let color = 'text-[#38BDF8]';

  if (status === ReportStatus.UNDER_REVIEW) {
    Icon = Eye;
    color = 'text-[#FBBF24]';
  } else if (status === ReportStatus.VERIFIED) {
    Icon = CheckCircle2;
    color = 'text-[#34D399]';
  } else if (status === ReportStatus.CLOSED) {
    Icon = ShieldCheck;
    color = 'text-[#A5A0C4]';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function VerdictText({ verdict }: { verdict: Verdict | string | null }) {
  if (!verdict) {
    return <span className="text-xs text-[#7F7A9F] whitespace-nowrap">Pending</span>;
  }
  let Icon = ShieldCheck;
  let color = 'text-[#34D399]';
  if (verdict === Verdict.SUSPICIOUS) {
    Icon = AlertTriangle;
    color = 'text-[#FBBF24]';
  } else if (verdict === Verdict.CONFIRMED_SCAM) {
    Icon = ShieldAlert;
    color = 'text-[#FB7185]';
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{verdict}</span>
    </span>
  );
}

export function RiskLevelText({ level, score }: { level: RiskLevel | string; score?: number }) {
  let Icon = ShieldCheck;
  let color = 'text-[#34D399]';
  if (level === RiskLevel.CAUTION) {
    Icon = AlertTriangle;
    color = 'text-[#FBBF24]';
  } else if (level === RiskLevel.HIGH) {
    Icon = ShieldAlert;
    color = 'text-[#FB7185]';
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{level}</span>
      {score !== undefined && (
        <span className="font-mono tabular-nums text-[#C9C4E4] font-normal">({score}/100)</span>
      )}
    </span>
  );
}

// Safely renders defanged URLs strictly as inert text — NEVER as clickable anchor tags.
export function DefangedUrl({
  value,
  className = '',
  showCopy = true,
}: {
  value: string;
  className?: string;
  showCopy?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!value) return;
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  if (!value) return <span className="text-xs text-[#7F7A9F]">No URL provided</span>;

  return (
    <div
      className={`inline-flex items-center gap-2 max-w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.22)] px-2.5 py-1.5 ${className}`}
    >
      <code className="font-mono text-xs text-[#7DD3FC] break-all select-all">
        {value}
      </code>
      {showCopy && (
        <button
          type="button"
          onClick={handleCopy}
          title="Copy defanged indicator"
          className="text-[#8E88B0] hover:text-white transition-colors shrink-0 p-0.5 rounded"
          aria-label="Copy defanged URL text"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="h-12 w-12 rounded-2xl bg-[#382069] border border-[rgba(216,180,254,0.24)] flex items-center justify-center mb-4">
        <Icon className="h-6 w-6 text-[#A78BFA]" />
      </div>
      <h3 className="font-display text-base font-semibold text-white">{title}</h3>
      <p className="text-sm text-[#9B95BA] max-w-md mt-1.5 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-4 py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] font-semibold text-sm hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[rgba(216,180,254,0.14)]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-4 px-5 animate-pulse">
          <div className="space-y-2 flex-1">
            <div className="h-3.5 w-48 rounded bg-[#3D2470]" />
            <div className="h-3 w-72 rounded bg-[#18142E]" />
          </div>
          <div className="h-3.5 w-24 rounded bg-[#3D2470]" />
        </div>
      ))}
    </div>
  );
}

export function DrawerModal({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-2xl h-full bg-[#1D0F3B] border-l border-[rgba(216,180,254,0.26)] flex flex-col animate-view-in"
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[rgba(216,180,254,0.20)] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-white truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#9B95BA] mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#9B95BA] hover:text-white hover:bg-[#3D2470] transition-colors shrink-0"
            aria-label="Close panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[rgba(216,180,254,0.17)]">
      <div>
        <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-white">
          {title}
        </h1>
        <p className="text-sm text-[#9B95BA] mt-1.5 max-w-2xl leading-relaxed">{description}</p>
      </div>
      {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
    </div>
  );
}
