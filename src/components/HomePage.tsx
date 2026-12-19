import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  FilePlus2,
  ScanSearch,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CampusAlert, PublicConfig, SafetyTip } from '../../shared/types.ts';
import { apiRequest, formatDateShort } from '../lib/api.ts';
import { BrandMark, DefangedUrl } from './ui/Primitives.tsx';

const HERO_IMG = '/src/assets/images/hero_campus_shield_1797658722546.jpg';

interface PublicOverview {
  stats: {
    activeCampuses: number;
    activeBranches: number;
    confirmedAlerts: number;
    totalReports: number;
  };
  recentAlerts: CampusAlert[];
  safetyTips: SafetyTip[];
}

interface HomePageProps {
  config: PublicConfig;
  isAuthenticated: boolean;
  onGoReport: () => void;
  onGoAuth: (mode?: 'login' | 'register' | 'setup') => void;
  onGoDashboard?: () => void;
  onGoScanner?: () => void;
  onGoAlerts?: () => void;
}

export function HomePage({
  config,
  isAuthenticated,
  onGoReport,
  onGoAuth,
  onGoDashboard,
  onGoScanner,
  onGoAlerts,
}: HomePageProps) {
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<PublicOverview>('/api/public/overview')
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  const content = (
    <div className="space-y-14 animate-view-in">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center py-4 lg:py-8">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#7DD3FC] mb-4">
            Andhra Pradesh · Telangana · Participating Aditya Degree Colleges
          </p>

          <h1 className="font-display text-3xl sm:text-4xl xl:text-[50px] font-extrabold leading-[1.1] tracking-tight text-white">
            PhishDesk – Aditya Campus Shield:{' '}
            <span className="bg-gradient-to-r from-[#38BDF8] via-[#A78BFA] to-[#E879F9] bg-clip-text text-transparent">
              Protecting Every Campus from Phishing &amp; Online Scams
            </span>
          </h1>
          <div className="h-1 w-32 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#8B5CF6] to-transparent mt-6" />

          <p className="text-[15px] sm:text-base text-[#E2DCF5] mt-6 leading-relaxed max-w-2xl">
            Inspect suspicious links safely without opening them, submit private threat reports with optional evidence, track reviewer verification in real time, and alert participating campuses once a scam is confirmed.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 mt-8">
            <button
              type="button"
              onClick={onGoReport}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#38BDF8] text-[#07111F] font-bold text-sm hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Report a Threat</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={onGoDashboard}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#382069] border border-[rgba(216,180,254,0.28)] text-white font-semibold text-sm hover:border-[#38BDF8] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Open Dashboard</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onGoAuth(config.needsAdminSetup ? 'setup' : 'login')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#382069] border border-[rgba(216,180,254,0.28)] text-white font-semibold text-sm hover:border-[#38BDF8] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{config.needsAdminSetup ? 'Admin Setup / Sign In' : 'Sign In / Register'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden bg-[#1B0E36] border border-[rgba(216,180,254,0.22)]">
          {!imgFailed ? (
            <img
              src={HERO_IMG}
              alt="Layered dark glass cybersecurity shield monolith"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_40%_40%,rgba(56,189,248,0.28),transparent_60%),linear-gradient(145deg,#2B1852,#190D33)]" />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#221242]/90 via-transparent to-transparent"
          />
          <div className="relative z-10 h-full flex flex-col justify-end p-6">
            <div className="text-xs font-medium text-[#7DD3FC]">Zero automatic link opening</div>
            <div className="font-display text-lg font-bold text-white mt-1">
              Human-verified alerts across AP &amp; Telangana
            </div>
          </div>
        </div>
      </section>

      {/* Full-width 4-column Live Platform Overview Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Participating Campuses', overview?.stats.activeCampuses ?? config.campuses.length, 'Configured by admin'],
          ['Degree Branches', overview?.stats.activeBranches ?? config.branches.length, 'AP & Telangana scope'],
          ['Confirmed Scam Alerts', overview?.stats.confirmedAlerts ?? 0, 'Reviewer verified only'],
          ['Threats Logged', overview?.stats.totalReports ?? 0, 'Anonymised tracking'],
        ].map(([label, val, hint]) => (
          <div
            key={String(label)}
            className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5"
          >
            <div className="text-xs font-medium text-[#C4B5E8]">{label}</div>
            <div className="font-display text-3xl font-bold text-white tabular-nums mt-2">
              {val}
            </div>
            <div className="text-[11px] text-[#9E8EC4] mt-1.5">{hint}</div>
          </div>
        ))}
      </section>

      {/* How It Works */}
      <section className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            How PhishDesk Protects Participating Campuses
          </h2>
          <p className="text-sm text-[#C4B5E8] mt-1.5 max-w-2xl">
            Every student report goes through safe inspection and authorised verification before becoming a campus-wide alert.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              step: '01. Inspect & Scan Safely',
              desc: 'Paste suspicious SMS, email, WhatsApp messages, or URLs into the Smart Phishing Scanner. Links are checked as inert text and are never opened.',
              icon: ScanSearch,
              cta: isAuthenticated ? 'Open Scanner' : 'Sign in to Scan',
              action: () => (isAuthenticated && onGoScanner ? onGoScanner() : onGoAuth('login')),
            },
            {
              step: '02. Report Privately',
              desc: 'Submit suspicious links, scam category, campus, branch, and optional screenshot evidence. Identical URLs are grouped anonymously without exposing student details.',
              icon: FilePlus2,
              cta: 'Open Report Page',
              action: onGoReport,
            },
            {
              step: '03. Verify & Broadcast Alerts',
              desc: 'Authorised campus reviewers mark each report Safe, Suspicious, or Confirmed Scam with an explanation, publishing only verified scams to the Alert Board.',
              icon: ShieldCheck,
              cta: isAuthenticated ? 'View Alert Board' : 'Sign in for Alerts',
              action: () => (isAuthenticated && onGoAlerts ? onGoAlerts() : onGoAuth('login')),
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.step}
                className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 flex flex-col"
              >
                <div className="h-10 w-10 rounded-lg bg-[#382069] border border-[rgba(216,180,254,0.22)] flex items-center justify-center mb-4">
                  <Icon className="h-5 w-5 text-[#7DD3FC]" />
                </div>
                <h3 className="font-display text-base font-semibold text-white">{card.step}</h3>
                <p className="text-xs text-[#D6CEF0] mt-2 leading-relaxed flex-1">{card.desc}</p>
                <button
                  type="button"
                  onClick={card.action}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#7DD3FC] hover:text-white cursor-pointer w-fit"
                >
                  <span>{card.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Confirmed Alerts Preview + Safety Tips */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[rgba(216,180,254,0.17)] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#FB7185]" />
              <h2 className="font-display text-base font-semibold text-white">
                Verified Campus Alert Highlights
              </h2>
            </div>
            <button
              type="button"
              onClick={() => (isAuthenticated && onGoAlerts ? onGoAlerts() : onGoAuth('login'))}
              className="text-xs font-medium text-[#7DD3FC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              {isAuthenticated ? 'View all alerts' : 'Sign in to filter'}
            </button>
          </div>

          {(overview?.recentAlerts.length ?? 0) === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-6">
              <ShieldCheck className="h-8 w-8 text-[#7DD3FC] mb-3" />
              <h3 className="font-display text-sm font-semibold text-white">
                No confirmed scam alerts published yet
              </h3>
              <p className="text-xs text-[#C4B5E8] mt-1.5 max-w-sm leading-relaxed">
                Unverified submissions are never displayed as alerts. Report suspicious messages so reviewers can verify and notify campuses.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[rgba(216,180,254,0.14)]">
              {overview!.recentAlerts.map((alert) => (
                <div key={alert.id} className="px-6 py-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#C4B5E8]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#FB7185]">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {alert.severity} · Verified Scam
                    </span>
                    <span className="tabular-nums">{formatDateShort(alert.publishedAt)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-white">{alert.title}</h3>
                  <p className="text-xs text-[#D6CEF0] leading-relaxed">{alert.summary}</p>
                  {alert.defangedIndicator && (
                    <div className="pt-1.5">
                      <DefangedUrl value={alert.defangedIndicator} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[rgba(216,180,254,0.17)] flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#7DD3FC]" />
            <h2 className="font-display text-base font-semibold text-white">Essential Cyber Safety</h2>
          </div>
          <div className="divide-y divide-[rgba(216,180,254,0.14)]">
            {(overview?.safetyTips ?? []).slice(0, 4).map((tip) => (
              <div key={tip.id} className="px-6 py-3.5">
                <div className="text-[11px] font-medium text-[#7DD3FC]">{tip.category}</div>
                <h3 className="text-sm font-medium text-white mt-0.5">{tip.title}</h3>
                <p className="text-xs text-[#C4B5E8] mt-1 leading-relaxed">{tip.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#311B5C] via-[#382069] to-[#2B1852] border border-[rgba(216,180,254,0.26)] px-6 py-8 sm:px-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <Users className="h-5 w-5 text-[#7DD3FC] shrink-0" />
            <span>Received a suspicious link or fake fee message?</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#D6CEF0] mt-2 leading-relaxed">
            Report it in under a minute so reviewers can investigate and protect students across participating campuses.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoReport}
          className="px-6 py-3 rounded-lg bg-[#38BDF8] text-[#07111F] font-bold text-sm hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Go to Report Page
        </button>
      </section>
    </div>
  );

  // Inside authenticated AppShell, just return content without extra outer header
  if (isAuthenticated) {
    return content;
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#190D33]/90 backdrop-blur-md border-b border-[rgba(216,180,254,0.20)]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-left cursor-pointer shrink-0"
          >
            <BrandMark />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#D6CEF0]">
            <a href="#top" className="text-white hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <button
              type="button"
              onClick={onGoReport}
              className="hover:text-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Report Threat
            </button>
            <button
              type="button"
              onClick={() => onGoAuth('login')}
              className="hover:text-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Scanner
            </button>
            <button
              type="button"
              onClick={() => onGoAuth('login')}
              className="hover:text-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Alert Board
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onGoAuth(config.needsAdminSetup ? 'setup' : 'login')}
              className="px-4 py-2 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-bold hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {config.needsAdminSetup ? 'Admin Setup' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-10">
        {content}
      </main>

      <footer className="border-t border-[rgba(216,180,254,0.17)] bg-[#190D33]/75 py-6 px-4 sm:px-8 mt-10">
        <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#B9AADE]">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#7DD3FC] shrink-0" />
            <span>PhishDesk – Aditya Campus Shield · Participating Aditya Degree Colleges (AP &amp; TS)</span>
          </div>
          <span>Never share passwords, OTPs, or banking details.</span>
        </div>
      </footer>
    </div>
  );
}
