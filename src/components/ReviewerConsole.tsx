import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Paperclip,
} from 'lucide-react';
import {
  DecisionLog,
  PublicConfig,
  ReportStatus,
  ThreatReport,
  Verdict,
} from '../../shared/types.ts';
import {
  apiRequest,
  downloadAuthenticatedFile,
  formatBytes,
  formatDateTime,
} from '../lib/api.ts';
import {
  DefangedUrl,
  DrawerModal,
  EmptyState,
  PageHeader,
  RiskLevelText,
  SkeletonRows,
  StatusText,
  VerdictText,
} from './ui/Primitives.tsx';

interface ReviewerConsoleProps {
  config: PublicConfig;
  refreshTick: number;
  onChanged: () => void;
}

export function ReviewerConsole({ config, refreshTick, onChanged }: ReviewerConsoleProps) {
  const [reports, setReports] = useState<ThreatReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [selected, setSelected] = useState<ThreatReport | null>(null);
  const [history, setHistory] = useState<DecisionLog[]>([]);

  // Decision Form State
  const [nextStatus, setNextStatus] = useState<'Under Review' | 'Verified' | 'Closed'>('Under Review');
  const [verdict, setVerdict] = useState<Verdict | ''>('');
  const [explanation, setExplanation] = useState('');
  const [publishAlert, setPublishAlert] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertAdvice, setAlertAdvice] = useState('');
  const [alertSeverity, setAlertSeverity] = useState<'High' | 'Critical'>('High');
  const [campusWideScope, setCampusWideScope] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadQueue = () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (stateFilter) params.set('state', stateFilter);

    apiRequest<{ reports: ThreatReport[] }>(`/api/reviewer/reports?${params.toString()}`)
      .then((res) => setReports(res.reports))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load review queue.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, stateFilter, refreshTick]);

  const openReport = (r: ThreatReport) => {
    setSelected(r);
    setNextStatus(
      r.status === ReportStatus.CLOSED
        ? 'Closed'
        : r.status === ReportStatus.VERIFIED
          ? 'Verified'
          : 'Under Review'
    );
    setVerdict(r.verdict || '');
    setExplanation(r.reviewerExplanation || '');
    setPublishAlert(false);
    setAlertTitle(`Verified ${r.scamCategory} Alert`);
    setAlertAdvice(
      'Do not click the link, reply to the sender, or share OTPs, passwords, or UPI PINs. Report similar messages immediately on PhishDesk.'
    );
    setAlertSeverity(r.preliminaryScore >= 70 ? 'Critical' : 'High');
    setCampusWideScope(true);
    setError('');

    apiRequest<{ decisions: DecisionLog[] }>(`/api/reviewer/reports/${r.id}/history`)
      .then((res) => setHistory(res.decisions))
      .catch(() => setHistory([]));
  };

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(`/api/reviewer/reports/${selected.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          status: publishAlert ? 'Verified' : nextStatus,
          verdict: verdict || null,
          explanation: explanation.trim(),
          publishAlert,
          alertTitle: alertTitle.trim(),
          alertAdvice: alertAdvice.trim(),
          alertSeverity,
          campusWideScope,
        }),
      });
      setNotice(
        publishAlert
          ? `Report ${selected.trackingCode} verified and published to the Campus Alert Board.`
          : `Decision saved for report ${selected.trackingCode}.`
      );
      setSelected(null);
      loadQueue();
      onChanged();
      setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reviewer decision.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="Reviewer Queue"
        description="Inspect reported messages, check duplicate URL clusters, record Safe, Suspicious, or Confirmed Scam verdicts, and publish verified alerts."
      />

      {notice && (
        <div className="rounded-lg bg-[#34D399]/10 border border-[#34D399]/35 px-4 py-3 text-xs text-[#D1FAE5] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#34D399] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && !selected && (
        <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-xs text-[#FECDD3]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-x-auto">
          {['', ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW, ReportStatus.VERIFIED, ReportStatus.CLOSED].map(
            (st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st ? 'bg-[#472A80] text-white' : 'text-[#9B95BA] hover:text-white'
                }`}
              >
                {st || 'All Statuses'}
              </button>
            )
          )}
        </div>

        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.24)] px-3 py-2 text-xs text-white focus:border-[#38BDF8]"
        >
          <option value="">All States</option>
          {config.states.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
        {loading ? (
          <SkeletonRows rows={5} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Review queue is empty"
            description="New student threat submissions matching your filters will appear here for human verification."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] font-medium text-[#8E88B0]">
                  <th className="py-3 px-6">Tracking ID</th>
                  <th className="py-3 px-4">Category &amp; Campus</th>
                  <th className="py-3 px-4">Preliminary</th>
                  <th className="py-3 px-4 text-right">Duplicates</th>
                  <th className="py-3 px-4">Status / Verdict</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(216,180,254,0.12)] text-xs">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-[#361F66] transition-colors">
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#7DD3FC]">{r.trackingCode}</div>
                      <div className="text-[11px] text-[#7F7A9F] mt-0.5 tabular-nums">
                        {formatDateTime(r.createdAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-medium text-white truncate">{r.scamCategory}</div>
                      <div className="text-[11px] text-[#8E88B0] truncate mt-0.5">
                        {r.campusName} · {r.branchName} · {r.stateCode}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <RiskLevelText level={r.preliminaryLevel} score={r.preliminaryScore} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {(r.duplicateCount ?? 1) > 1 ? (
                        <span className="text-[#FBBF24] font-semibold">{r.duplicateCount} matched</span>
                      ) : (
                        <span className="text-[#7F7A9F]">1</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        <StatusText status={r.status} />
                        <div>
                          <VerdictText verdict={r.verdict} />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openReport(r)}
                        className="px-3 py-1.5 rounded-lg bg-[#422778] border border-[rgba(167,139,250,0.24)] text-xs font-medium text-white hover:border-[#38BDF8] transition-colors cursor-pointer"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Slide-Over Drawer */}
      <DrawerModal
        open={Boolean(selected)}
        title={selected ? `Review ${selected.trackingCode}` : ''}
        subtitle={
          selected
            ? `${selected.campusName} · ${selected.branchName} · ${selected.stateName || selected.stateCode}`
            : ''
        }
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#221242] border border-[rgba(216,180,254,0.20)] p-4 text-xs">
              <div>
                <div className="text-[#8E88B0]">Reported by (authorised view)</div>
                <div className="text-white font-medium mt-1">{selected.reporterName || 'Student'}</div>
                <div className="text-[#9B95BA] mt-0.5 break-all">{selected.reporterEmail}</div>
                {selected.reporterStudentId && (
                  <div className="font-mono text-[#7DD3FC] mt-0.5">ID: {selected.reporterStudentId}</div>
                )}
              </div>
              <div>
                <div className="text-[#8E88B0]">Cluster / Duplicate check</div>
                <div className="text-white font-semibold mt-1 tabular-nums">
                  {selected.duplicateCount ?? 1} matching report{(selected.duplicateCount ?? 1) === 1 ? '' : 's'}
                </div>
                <div className="mt-1.5">
                  <RiskLevelText level={selected.preliminaryLevel} score={selected.preliminaryScore} />
                </div>
              </div>
            </div>

            {selected.defangedUrl && (
              <div>
                <div className="text-xs font-medium text-[#9B95BA] mb-1.5">
                  Defanged URL (never open directly)
                </div>
                <DefangedUrl value={selected.defangedUrl} />
              </div>
            )}

            {selected.messageText && (
              <div>
                <div className="text-xs font-medium text-[#9B95BA] mb-1.5">Submitted Message</div>
                <div className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.20)] p-4 text-xs text-[#DDD9F2] whitespace-pre-wrap leading-relaxed">
                  {selected.messageText}
                </div>
              </div>
            )}

            {selected.evidence.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#9B95BA]">Evidence Attachments</div>
                {selected.evidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.22)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip className="h-4 w-4 text-[#A78BFA] shrink-0" />
                      <span className="text-white truncate">{ev.originalName}</span>
                      <span className="text-[#7F7A9F] tabular-nums shrink-0">{formatBytes(ev.sizeBytes)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadAuthenticatedFile(
                          `/api/reports/${selected.id}/evidence/${ev.id}`,
                          ev.originalName
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-[#7DD3FC] hover:text-white font-medium cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Decision Form */}
            <form
              onSubmit={handleDecision}
              className="space-y-4 rounded-xl bg-[#311B5C] border border-[rgba(216,180,254,0.26)] p-5"
            >
              <h3 className="font-display text-sm font-semibold text-white">Record Reviewer Decision</h3>

              {error && (
                <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-3 py-2 text-xs text-[#FECDD3]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Verdict</label>
                  <select
                    value={verdict}
                    onChange={(e) => {
                      const v = e.target.value as Verdict | '';
                      setVerdict(v);
                      if (v !== Verdict.CONFIRMED_SCAM) setPublishAlert(false);
                      if (v) setNextStatus('Verified');
                    }}
                    className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white focus:border-[#38BDF8]"
                  >
                    <option value="">No final verdict yet</option>
                    <option value={Verdict.SAFE}>Safe</option>
                    <option value={Verdict.SUSPICIOUS}>Suspicious</option>
                    <option value={Verdict.CONFIRMED_SCAM}>Confirmed Scam</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Workflow Status</label>
                  <select
                    value={publishAlert ? 'Verified' : nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as 'Under Review' | 'Verified' | 'Closed')}
                    disabled={publishAlert}
                    className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white disabled:opacity-60 focus:border-[#38BDF8]"
                  >
                    <option value="Under Review">Under Review</option>
                    <option value="Verified">Verified</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1">
                  Reviewer Explanation (visible to reporter)
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Explain clearly why this was classified as Safe, Suspicious, or Confirmed Scam."
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4] focus:border-[#38BDF8]"
                />
              </div>

              {/* Publish Alert Toggle (Strictly gated on Confirmed Scam!) */}
              <div className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.22)] p-3.5 space-y-3">
                <label
                  className={`flex items-start gap-2.5 text-xs ${
                    verdict === Verdict.CONFIRMED_SCAM
                      ? 'text-white cursor-pointer'
                      : 'text-[#A99ACE] cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={verdict !== Verdict.CONFIRMED_SCAM}
                    checked={publishAlert}
                    onChange={(e) => setPublishAlert(e.target.checked)}
                    className="mt-0.5 accent-[#FB7185]"
                  />
                  <span>
                    <strong className="inline-flex items-center gap-1">
                      <BellRing className="h-3.5 w-3.5 text-[#FB7185]" />
                      Publish verified alert to Campus Alert Board
                    </strong>
                    <span className="block text-[11px] text-[#8E88B0] mt-0.5">
                      Available only when verdict is &ldquo;Confirmed Scam&rdquo;. Unverified reports are never published.
                    </span>
                  </span>
                </label>

                {publishAlert && verdict === Verdict.CONFIRMED_SCAM && (
                  <div className="space-y-3 pt-2 border-t border-[rgba(216,180,254,0.17)]">
                    <input
                      type="text"
                      value={alertTitle}
                      onChange={(e) => setAlertTitle(e.target.value)}
                      placeholder="Alert headline"
                      className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
                    />
                    <textarea
                      rows={2}
                      value={alertAdvice}
                      onChange={(e) => setAlertAdvice(e.target.value)}
                      placeholder="Student safety advice"
                      className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <select
                        value={alertSeverity}
                        onChange={(e) => setAlertSeverity(e.target.value as 'High' | 'Critical')}
                        className="rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-1.5 text-xs text-white"
                      >
                        <option value="High">High Severity</option>
                        <option value="Critical">Critical Severity</option>
                      </select>
                      <label className="inline-flex items-center gap-2 text-xs text-[#C9C4E4] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={campusWideScope}
                          onChange={(e) => setCampusWideScope(e.target.checked)}
                          className="accent-[#38BDF8]"
                        />
                        <span>Alert all participating campuses in {selected.stateCode}</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] font-semibold text-xs hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {saving ? 'Saving decision...' : publishAlert ? 'Save & Publish Verified Alert' : 'Save Decision'}
              </button>
            </form>

            {history.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-[#C9C4E4] mb-2">Decision History</h3>
                <div className="divide-y divide-[rgba(216,180,254,0.14)] rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.20)]">
                  {history.map((h) => (
                    <div key={h.id} className="px-4 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[#9B95BA]">
                        <span className="font-medium text-white">{h.reviewerName}</span>
                        <span className="tabular-nums text-[11px]">{formatDateTime(h.decidedAt)}</span>
                      </div>
                      <div className="text-[11px] text-[#7DD3FC] mt-0.5">
                        {h.previousStatus} → {h.newStatus}
                        {h.verdict ? ` · ${h.verdict}` : ''}
                        {h.alertPublished ? ' · Alert Published' : ''}
                      </div>
                      <p className="text-[#C9C4E4] mt-1 leading-relaxed">{h.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DrawerModal>
    </div>
  );
}
