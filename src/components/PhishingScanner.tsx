import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Info,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { RiskLevel, ScanHistoryItem, ScanResult } from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { DefangedUrl, PageHeader, RiskLevelText } from './ui/Primitives.tsx';

const PRISM_IMG = '/src/assets/images/scanner_prism_visual_1797658722213.jpg';

interface PhishingScannerProps {
  onSendToReport: (payload: { url: string; message: string }) => void;
}

export function PhishingScanner({ onSendToReport }: PhishingScannerProps) {
  const [urlInput, setUrlInput] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const loadHistory = () => {
    apiRequest<{ history: ScanHistoryItem[] }>('/api/scanner/history')
      .then((res) => setHistory(res.history))
      .catch(() => {
        // non-blocking
      });
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!urlInput.trim() && !messageInput.trim()) {
      setError('Paste a suspicious URL or message text to inspect.');
      return;
    }
    setScanning(true);
    try {
      const res = await apiRequest<{ result: ScanResult }>('/api/scanner/analyze', {
        method: 'POST',
        body: JSON.stringify({
          url: urlInput.trim(),
          message: messageInput.trim(),
          saveHistory: true,
        }),
      });
      setResult(res.result);
      loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze input.');
    } finally {
      setScanning(false);
    }
  };

  const scoreColor =
    result?.riskLevel === RiskLevel.HIGH
      ? '#FB7185'
      : result?.riskLevel === RiskLevel.CAUTION
        ? '#FBBF24'
        : '#34D399';

  const ringCircumference = 2 * Math.PI * 46;
  const ringOffset = result ? ringCircumference - (result.score / 100) * ringCircumference : ringCircumference;

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="Smart Phishing Scanner"
        description="Inspect suspicious URLs or message wording for warning signs. Submitted links are analyzed purely as text and are never opened or fetched."
      />

      {/* Preliminary notice banner (clean all-around border, no thick left stripe) */}
      <div className="rounded-xl bg-[#311B5C] border border-[#38BDF8]/30 p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-[#38BDF8] shrink-0 mt-0.5" />
        <div className="text-xs text-[#C9C4E4] leading-relaxed">
          <span className="font-semibold text-white">Preliminary assessment only:</span> Automated checks highlight common URL tricks and suspicious phrasing — they are not proof that a message is a scam or guarantee that it is safe. Always escalate uncertain messages to an authorised campus reviewer.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-6 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 space-y-5"
        >
          <div>
            <label htmlFor="scan-url" className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
              Suspicious URL (optional — never opened)
            </label>
            <input
              id="scan-url"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste link as plain text"
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm font-mono text-[#7DD3FC] placeholder-[#9E8EC4] focus:border-[#38BDF8]"
            />
          </div>

          <div>
            <label htmlFor="scan-msg" className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
              Suspicious SMS, Email, or WhatsApp Message
            </label>
            <textarea
              id="scan-msg"
              rows={7}
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder="Paste the message text you received. Remove any personal passwords, OTPs, or banking numbers first."
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#9E8EC4] focus:border-[#38BDF8] leading-relaxed"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-3.5 py-2.5 text-xs text-[#FECDD3]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] font-semibold text-sm hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ScanSearch className="h-4 w-4" />
              <span>{scanning ? 'Inspecting...' : 'Analyze Threat Indicators'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUrlInput('');
                setMessageInput('');
                setResult(null);
                setError('');
              }}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-[#A5A0C4] hover:text-white hover:bg-[#3D2470] transition-colors cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          </div>
        </form>

        {/* Results Panel */}
        <div className="lg:col-span-6 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
          {!result ? (
            <div className="flex flex-col">
              <div className="relative h-52 overflow-hidden bg-[#1B0E36]">
                {!imgFailed ? (
                  <img
                    src={PRISM_IMG}
                    alt="Optical prism separating neon blue light over dark glass"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover opacity-85"
                  />
                ) : (
                  <div className="h-full w-full bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.22),transparent_65%),#1B0E36]" />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#2B1852] via-[#2B1852]/30 to-transparent"
                />
              </div>
              <div className="p-6">
                <h2 className="font-display text-lg font-semibold text-white">
                  What this scanner checks
                </h2>
                <ul className="mt-3 space-y-2.5 text-xs text-[#A5A0C4] leading-relaxed">
                  <li>Hidden destinations via URL shorteners, raw IP hosts, and encoded punycode domains.</li>
                  <li>Deceptive subdomains, uncommon domain endings, and direct APK or executable download links.</li>
                  <li>Urgency pressure tactics, OTP/PIN/KYC demands, QR refund bait, and scholarship or job fee lures.</li>
                  <li>Impersonation claims referencing college leadership, exams, or banking services.</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-6 animate-view-in">
              {/* Risk Gauge Header */}
              <div className="flex items-center gap-5 pb-5 border-b border-[rgba(216,180,254,0.17)]">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                    <circle
                      cx="56"
                      cy="56"
                      r="46"
                      fill="none"
                      stroke="rgba(167,139,250,0.15)"
                      strokeWidth="9"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r="46"
                      fill="none"
                      stroke={scoreColor}
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-bold text-white tabular-nums">
                      {result.score}
                    </span>
                    <span className="text-[10px] text-[#9B95BA]">Risk score</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <RiskLevelText level={result.riskLevel} />
                  <p className="text-sm text-[#DDD9F2] mt-2 leading-relaxed">{result.summary}</p>
                </div>
              </div>

              {result.sensitiveDataDetected.length > 0 && (
                <div className="rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/30 px-4 py-3 text-xs text-[#FDE68A] space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Sensitive data reminder
                  </div>
                  {result.sensitiveDataDetected.map((w, i) => (
                    <div key={i}>{w}</div>
                  ))}
                </div>
              )}

              {result.defangedUrls.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#C9C4E4] mb-2">
                    Detected links (defanged &amp; disabled for safety)
                  </h3>
                  <div className="flex flex-col gap-2">
                    {result.defangedUrls.map((u, idx) => (
                      <DefangedUrl key={idx} value={u} />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-[#C9C4E4] mb-2.5">
                  Warning signs explained ({result.findings.length})
                </h3>
                {result.findings.length === 0 ? (
                  <div className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.17)] px-4 py-3 text-xs text-[#A5A0C4] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#34D399] shrink-0" />
                    <span>No common phishing signatures matched. Still verify unknown senders manually.</span>
                  </div>
                ) : (
                  <div className="divide-y divide-[rgba(216,180,254,0.14)] rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.20)]">
                    {result.findings.map((f) => {
                      const sevColor =
                        f.severity === 'high'
                          ? 'text-[#FB7185]'
                          : f.severity === 'medium'
                            ? 'text-[#FBBF24]'
                            : 'text-[#38BDF8]';
                      return (
                        <div key={f.id} className="px-4 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white">{f.title}</span>
                            <span className={`text-[11px] font-medium capitalize shrink-0 ${sevColor}`}>
                              {f.severity} signal
                            </span>
                          </div>
                          <p className="text-xs text-[#9B95BA] mt-1 leading-relaxed">
                            {f.explanation}
                          </p>
                          <div className="mt-1.5 text-[11px] text-[#7F7A9F] font-mono break-all">
                            Matched: {f.evidence}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-[#382069] border border-[rgba(216,180,254,0.24)] px-4 py-3 text-[11px] text-[#B8B2D6] leading-relaxed">
                {result.disclaimer}
              </div>

              <button
                type="button"
                onClick={() =>
                  onSendToReport({
                    url: urlInput.trim() || result.detectedUrls[0] || '',
                    message: messageInput.trim(),
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#8B5CF6] text-white font-semibold text-sm hover:bg-[#A78BFA] hover:text-[#221242] transition-colors cursor-pointer"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>Submit This Threat to Campus Reviewers</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Recent Scan History */}
      <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[rgba(216,180,254,0.17)]">
          <h2 className="font-display text-base font-semibold text-white">Your Recent Checks</h2>
        </div>
        {history.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-[#7F7A9F]">
            Your preliminary scan summaries will appear here after you inspect a link or message.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] font-medium text-[#8E88B0]">
                  <th className="py-3 px-6">Preview (defanged)</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Risk Indicator</th>
                  <th className="py-3 px-4 text-right">Signals</th>
                  <th className="py-3 px-6 text-right">Checked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(216,180,254,0.12)] text-xs">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-[#361F66]">
                    <td className="py-3 px-6 font-mono text-[#CFCBE6] max-w-sm truncate">
                      {item.defangedPreview}
                    </td>
                    <td className="py-3 px-4 capitalize text-[#9B95BA] whitespace-nowrap">
                      {item.inputType}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <RiskLevelText level={item.riskLevel} score={item.riskScore} />
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#C9C4E4]">
                      {item.findingCount}
                    </td>
                    <td className="py-3 px-6 text-right tabular-nums text-[#8E88B0] whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
