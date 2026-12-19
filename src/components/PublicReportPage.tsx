import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Shield,
} from 'lucide-react';
import { PublicConfig, StateCode } from '../../shared/types.ts';
import { BrandMark, PageHeader } from './ui/Primitives.tsx';

interface PublicReportPageProps {
  config: PublicConfig;
  initialDraft?: { url: string; message: string } | null;
  onGoHome: () => void;
  onProceedToAuth: (draft: { url: string; message: string }) => void;
}

export function PublicReportPage({
  config,
  initialDraft,
  onGoHome,
  onProceedToAuth,
}: PublicReportPageProps) {
  const [stateCode, setStateCode] = useState<StateCode>(StateCode.AP);
  const [campusId, setCampusId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [category, setCategory] = useState(config.scamCategories[0] || '');
  const [url, setUrl] = useState(initialDraft?.url || '');
  const [message, setMessage] = useState(initialDraft?.message || '');

  const campusesForState = useMemo(
    () => config.campuses.filter((c) => c.stateCode === stateCode),
    [config.campuses, stateCode]
  );

  const effectiveCampusId = campusesForState.some((c) => c.id === campusId)
    ? campusId
    : campusesForState[0]?.id || '';
  const effectiveBranchId = config.branches.some((b) => b.id === branchId)
    ? branchId
    : config.branches[0]?.id || '';

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    onProceedToAuth({ url: url.trim(), message: message.trim() });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-[#190D33]/90 backdrop-blur-md border-b border-[rgba(216,180,254,0.20)]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button type="button" onClick={onGoHome} className="text-left cursor-pointer shrink-0">
            <BrandMark />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#D6CEF0]">
            <button
              type="button"
              onClick={onGoHome}
              className="hover:text-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Home
            </button>
            <span className="text-white whitespace-nowrap shrink-0">Report Threat</span>
          </nav>

          <button
            type="button"
            onClick={() => onProceedToAuth({ url: url.trim(), message: message.trim() })}
            className="px-4 py-2 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-bold hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-10 space-y-8 animate-view-in">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B5E8] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </button>

        <PageHeader
          title="Report a Suspicious Threat"
          description="Draft your phishing or scam report below. To prevent spam and protect campus tracking, you will sign in or verify your college account before final submission."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleContinue}
            className="lg:col-span-8 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">State</label>
                <select
                  value={stateCode}
                  onChange={(e) => {
                    setStateCode(e.target.value as StateCode);
                    setCampusId('');
                  }}
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2.5 text-sm text-white focus:border-[#38BDF8]"
                >
                  {config.states.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">College Campus</label>
                <select
                  value={effectiveCampusId}
                  onChange={(e) => setCampusId(e.target.value)}
                  disabled={campusesForState.length === 0}
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2.5 text-sm text-white disabled:opacity-60 focus:border-[#38BDF8]"
                >
                  {campusesForState.length === 0 ? (
                    <option value="">Admin setup required</option>
                  ) : (
                    campusesForState.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">Degree Branch</label>
                <select
                  value={effectiveBranchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  disabled={config.branches.length === 0}
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2.5 text-sm text-white disabled:opacity-60 focus:border-[#38BDF8]"
                >
                  {config.branches.length === 0 ? (
                    <option value="">Admin setup required</option>
                  ) : (
                    config.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">Scam Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2.5 text-sm text-white focus:border-[#38BDF8]"
              >
                {config.scamCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                Suspicious URL (optional — never opened)
              </label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste the suspicious web address"
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm font-mono text-[#7DD3FC] placeholder-[#9E8EC4] focus:border-[#38BDF8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                Suspicious Message Text
              </label>
              <textarea
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Paste the suspicious SMS, email, or WhatsApp message. Never include your own passwords, OTPs, or banking details."
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#9E8EC4] focus:border-[#38BDF8] leading-relaxed"
              />
            </div>

            <div className="pt-2 border-t border-[rgba(216,180,254,0.17)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <span className="text-xs text-[#C4B5E8] flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#7DD3FC] shrink-0" />
                Your draft is carried straight over after sign-in.
              </span>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] font-bold text-sm hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Sign In to Submit Report</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>

          <aside className="lg:col-span-4 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#A78BFA]" />
              <h2 className="font-display text-base font-semibold text-white">Before You Submit</h2>
            </div>
            <ul className="space-y-3 text-xs text-[#D6CEF0] leading-relaxed">
              <li>Never include your own passwords, OTPs, UPI PINs, or banking numbers.</li>
              <li>Do not tap or open the suspicious link in your browser.</li>
              <li>Once signed in, you can also attach PNG, JPEG, WEBP, PDF, or TXT evidence screenshots (max 2 MB).</li>
              <li>Reports stay private and are only published to the Campus Alert Board after an authorised reviewer confirms the threat.</li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
