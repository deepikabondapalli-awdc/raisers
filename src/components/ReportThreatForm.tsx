import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Paperclip,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AuthUser,
  PublicConfig,
  StateCode,
  ThreatReport,
} from '../../shared/types.ts';
import { apiRequest, formatBytes } from '../lib/api.ts';
import { PageHeader } from './ui/Primitives.tsx';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain'];
const MAX_BYTES = 2 * 1024 * 1024;

interface ReportThreatFormProps {
  user: AuthUser;
  config: PublicConfig;
  prefill?: { url: string; message: string } | null;
  onSubmitted: (report: ThreatReport) => void;
  onClearPrefill: () => void;
}

export function ReportThreatForm({
  user,
  config,
  prefill,
  onSubmitted,
  onClearPrefill,
}: ReportThreatFormProps) {
  const [stateCode, setStateCode] = useState<StateCode>(user.stateCode || StateCode.AP);
  const [campusId, setCampusId] = useState(user.campusId || '');
  const [branchId, setBranchId] = useState(user.branchId || '');
  const [scamCategory, setScamCategory] = useState(config.scamCategories[0] || '');
  const [submittedUrl, setSubmittedUrl] = useState(prefill?.url || '');
  const [messageText, setMessageText] = useState(prefill?.message || '');
  const [senderInfo, setSenderInfo] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<{
    fileName: string;
    mimeType: string;
    base64Data: string;
    sizeBytes: number;
  } | null>(null);
  const [sensitiveWarnings, setSensitiveWarnings] = useState<string[]>([]);
  const [sensitiveAck, setSensitiveAck] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successReport, setSuccessReport] = useState<ThreatReport | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const handleFileChange = (file: File | null) => {
    setError('');
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Only PNG, JPEG, WEBP images, PDF documents, or plain text files are accepted.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Evidence file must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEvidenceFile({
          fileName: file.name,
          mimeType: file.type,
          base64Data: reader.result,
          sizeBytes: file.size,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSensitiveWarnings([]);

    if (!effectiveCampusId || !effectiveBranchId) {
      setError('Campuses and branches must be configured by your administrator before submitting reports.');
      return;
    }
    if (!submittedUrl.trim() && !messageText.trim()) {
      setError('Provide either the suspicious URL or the message text you received.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ report: ThreatReport }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          stateCode,
          campusId: effectiveCampusId,
          branchId: effectiveBranchId,
          scamCategory,
          submittedUrl: submittedUrl.trim(),
          messageText: messageText.trim(),
          senderInfo: senderInfo.trim(),
          sensitiveWarningAcknowledged: sensitiveAck,
          evidence: evidenceFile
            ? {
                fileName: evidenceFile.fileName,
                mimeType: evidenceFile.mimeType,
                base64Data: evidenceFile.base64Data,
              }
            : undefined,
        }),
      });
      onClearPrefill();
      setSuccessReport(res.report);
      setSubmittedUrl('');
      setMessageText('');
      setSenderInfo('');
      setEvidenceFile(null);
      setSensitiveAck(false);
      if (res.report) {
        onSubmitted(res.report);
      }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'data' in err) {
        const d = (err as { data?: { sensitiveWarnings?: string[] } }).data;
        if (Array.isArray(d?.sensitiveWarnings)) {
          setSensitiveWarnings(d.sensitiveWarnings);
        }
      }
      setError(err instanceof Error ? err.message : 'Unable to submit threat report.');
    } finally {
      setSubmitting(false);
    }
  };

  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="Report a Threat"
        description="Submit suspicious links, messages, or impersonation attempts for review by authorised campus staff. Reports remain private until verified."
      />

      {successReport && (
        <div className="rounded-xl bg-[#34D399]/10 border border-[#34D399]/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#34D399] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Report submitted securely · Tracking ID{' '}
                <span className="font-mono text-[#7DD3FC]">{successReport.trackingCode}</span>
              </h2>
              <p className="text-xs text-[#C7F9E5] mt-1">
                Status is currently Submitted. It will not appear as a confirmed alert unless an authorised reviewer verifies it as a scam.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessReport(null)}
            className="text-xs font-medium text-[#A7F3D0] hover:text-white cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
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
              <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                College Campus
              </label>
              <select
                value={effectiveCampusId}
                onChange={(e) => setCampusId(e.target.value)}
                disabled={campusesForState.length === 0}
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2.5 text-sm text-white disabled:opacity-50 focus:border-[#38BDF8]"
              >
                {campusesForState.length === 0 ? (
                  <option value="">No campus configured</option>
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
              <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                Degree Branch
              </label>
              <select
                value={effectiveBranchId}
                onChange={(e) => setBranchId(e.target.value)}
                disabled={config.branches.length === 0}
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2.5 text-sm text-white disabled:opacity-50 focus:border-[#38BDF8]"
              >
                {config.branches.length === 0 ? (
                  <option value="">No branch configured</option>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                Scam Category
              </label>
              <select
                value={scamCategory}
                onChange={(e) => setScamCategory(e.target.value)}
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
                Sender Phone / Email / Group (optional)
              </label>
              <input
                type="text"
                value={senderInfo}
                onChange={(e) => setSenderInfo(e.target.value)}
                placeholder="Caller number, email, or group name"
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#9E8EC4] focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
              Suspicious URL (optional — stored inertly, never opened)
            </label>
            <input
              type="text"
              value={submittedUrl}
              onChange={(e) => setSubmittedUrl(e.target.value)}
              placeholder="Paste the suspicious web address"
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm font-mono text-[#7DD3FC] placeholder-[#9E8EC4] focus:border-[#38BDF8]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
              Suspicious Message Content
            </label>
            <textarea
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Paste the suspicious SMS, email, or chat message. Do not include your own passwords, OTPs, or banking numbers."
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#9E8EC4] focus:border-[#38BDF8] leading-relaxed"
            />
          </div>

          {/* Evidence Upload */}
          <div>
            <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
              Optional Evidence Screenshot or Document (max 2 MB)
            </label>
            <input
              ref={fileRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              className="hidden"
            />
            {!evidenceFile ? (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[rgba(167,139,250,0.28)] bg-[#221242] py-6 px-4 text-xs text-[#9B95BA] hover:border-[#38BDF8]/60 hover:text-white transition-colors cursor-pointer"
              >
                <Upload className="h-5 w-5 text-[#A78BFA]" />
                <span>Click to attach PNG, JPEG, WEBP, PDF, or TXT evidence</span>
                <span className="text-[11px] text-[#A99ACE]">
                  Stored privately outside web root · Verified by file signature
                </span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Paperclip className="h-4 w-4 text-[#38BDF8] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">
                      {evidenceFile.fileName}
                    </div>
                    <div className="text-[11px] text-[#8E88B0] tabular-nums">
                      {evidenceFile.mimeType} · {formatBytes(evidenceFile.sizeBytes)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEvidenceFile(null);
                    if (fileRef.current) fileRef.current.value = '';
                  }}
                  className="p-1.5 rounded text-[#9B95BA] hover:text-[#FB7185] transition-colors cursor-pointer"
                  aria-label="Remove attached file"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {sensitiveWarnings.length > 0 && (
            <div className="rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/35 p-4 space-y-2 text-xs text-[#FDE68A]">
              <div className="font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Potential personal secret detected
              </div>
              <ul className="list-disc pl-5 space-y-1">
                {sensitiveWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              <label className="flex items-start gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sensitiveAck}
                  onChange={(e) => setSensitiveAck(e.target.checked)}
                  className="mt-0.5 accent-[#38BDF8]"
                />
                <span>
                  I confirm this message contains only the scammer&apos;s wording and does not include my own passwords, OTPs, or banking details.
                </span>
              </label>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-xs text-[#FECDD3]">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[rgba(216,180,254,0.17)]">
            <span className="text-xs text-[#8E88B0] tabular-nums">
              Submission date: {todayDisplay}
            </span>
            <button
              type="submit"
              disabled={submitting || config.campuses.length === 0 || config.branches.length === 0}
              className="px-6 py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] font-semibold text-sm hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Submitting report...' : 'Submit Threat Report'}
            </button>
          </div>
        </form>

        {/* Privacy & Safety Guidelines */}
        <aside className="lg:col-span-4 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#8B5CF6]" />
            <h2 className="font-display text-base font-semibold text-white">Safety Guarantee</h2>
          </div>

          <div className="space-y-4 text-xs text-[#A5A0C4] leading-relaxed">
            <div>
              <div className="font-semibold text-white mb-1">Never share secrets</div>
              PhishDesk never asks for your passwords, OTPs, UPI PINs, CVV, or bank account numbers. Blur them out before attaching screenshots.
            </div>
            <div>
              <div className="font-semibold text-white mb-1">Your identity stays protected</div>
              On Community Reports, identical URLs are grouped anonymously with student counts only. Personal names, emails, and IDs are never publicly displayed.
            </div>
            <div>
              <div className="font-semibold text-white mb-1">Human verification required</div>
              Reports enter the review queue with status &ldquo;Submitted&rdquo;. They are never broadcast as campus alerts until an authorised reviewer confirms the threat.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
