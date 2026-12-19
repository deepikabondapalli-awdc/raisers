import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileSearch,
  Paperclip,
  Search,
} from 'lucide-react';
import { ReportStatus, ThreatReport } from '../../shared/types.ts';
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

const STAGES: ReportStatus[] = [
  ReportStatus.SUBMITTED,
  ReportStatus.UNDER_REVIEW,
  ReportStatus.VERIFIED,
  ReportStatus.CLOSED,
];

interface ReportTrackingProps {
  onNavigate: (view: string) => void;
  refreshTick: number;
}

export function ReportTracking({ onNavigate, refreshTick }: ReportTrackingProps) {
  const [reports, setReports] = useState<ThreatReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ThreatReport | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ reports: ThreatReport[] }>('/api/reports/mine')
      .then((res) => {
        if (active) setReports(res.reports);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load reports.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          r.trackingCode.toLowerCase().includes(q) ||
          r.scamCategory.toLowerCase().includes(q) ||
          r.defangedUrl.toLowerCase().includes(q) ||
          r.messageText.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reports, statusFilter, query]);

  const handleDownload = async (reportId: string, evidenceId: string, fileName: string) => {
    setDownloadingId(evidenceId);
    try {
      await downloadAuthenticatedFile(`/api/reports/${reportId}/evidence/${evidenceId}`, fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="My Report Tracking"
        description="Follow every threat you have reported from initial submission through reviewer verification and closure."
        actions={
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="px-4 py-2 rounded-lg bg-[#38BDF8] text-[#07111F] text-sm font-semibold hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
          >
            New Report
          </button>
        }
      />

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-x-auto">
          {['all', ...STAGES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-[#472A80] text-white'
                  : 'text-[#9B95BA] hover:text-white'
              }`}
            >
              {st === 'all' ? 'All Reports' : st}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-[#7F7A9F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracking ID or URL..."
            className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.24)] pl-9 pr-3 py-2 text-xs text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-xs text-[#FECDD3]">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
        {loading ? (
          <SkeletonRows rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title={reports.length === 0 ? 'No reports submitted yet' : 'No matching reports'}
            description={
              reports.length === 0
                ? 'When you submit a suspicious message or URL, you can monitor its review status and outcome right here.'
                : 'Try adjusting your status filter or search query.'
            }
            actionLabel={reports.length === 0 ? 'Report a Threat' : undefined}
            onAction={reports.length === 0 ? () => onNavigate('report') : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] font-medium text-[#8E88B0]">
                  <th className="py-3 px-6">Tracking ID</th>
                  <th className="py-3 px-4">Category &amp; Indicator</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-6 text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(216,180,254,0.12)] text-xs">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelected(r)}
                    className="hover:bg-[#361F66] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-6 font-mono font-medium text-[#7DD3FC] whitespace-nowrap">
                      {r.trackingCode}
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="font-medium text-white truncate">{r.scamCategory}</div>
                      <div className="text-[11px] text-[#8E88B0] font-mono truncate mt-0.5">
                        {r.defangedUrl || r.messageText.slice(0, 72)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusText status={r.status} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <VerdictText verdict={r.verdict} />
                    </td>
                    <td className="py-3.5 px-6 text-right text-[#8E88B0] tabular-nums whitespace-nowrap">
                      {formatDateTime(r.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Report Detail Drawer */}
      <DrawerModal
        open={Boolean(selected)}
        title={selected ? `Report ${selected.trackingCode}` : ''}
        subtitle={
          selected
            ? `${selected.scamCategory} · ${selected.campusName || ''} · ${selected.branchName || ''}`
            : ''
        }
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-6">
            {/* 4-Stage Visual Progress */}
            <div>
              <div className="text-xs font-medium text-[#9B95BA] mb-3">Verification progress</div>
              <div className="grid grid-cols-4 gap-2">
                {STAGES.map((stage, idx) => {
                  const currentIdx = STAGES.indexOf(selected.status);
                  const reached = idx <= currentIdx;
                  return (
                    <div key={stage} className="space-y-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          reached ? 'bg-[#38BDF8]' : 'bg-[#402675]'
                        }`}
                      />
                      <div
                        className={`text-[11px] font-medium ${
                          reached ? 'text-white' : 'text-[#A99ACE]'
                        }`}
                      >
                        {stage}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#221242] border border-[rgba(216,180,254,0.20)] p-4 text-xs">
              <div>
                <div className="text-[#8E88B0]">Status</div>
                <div className="mt-1">
                  <StatusText status={selected.status} />
                </div>
              </div>
              <div>
                <div className="text-[#8E88B0]">Reviewer Verdict</div>
                <div className="mt-1">
                  <VerdictText verdict={selected.verdict} />
                </div>
              </div>
              <div>
                <div className="text-[#8E88B0]">Preliminary Scan</div>
                <div className="mt-1">
                  <RiskLevelText level={selected.preliminaryLevel} score={selected.preliminaryScore} />
                </div>
              </div>
              <div>
                <div className="text-[#8E88B0]">Matching Reports</div>
                <div className="mt-1 text-white tabular-nums font-medium">
                  {selected.duplicateCount ?? 1} total
                </div>
              </div>
            </div>

            {selected.reviewerExplanation && (
              <div className="rounded-xl bg-[#311B5C] border border-[#8B5CF6]/30 p-4">
                <div className="text-xs font-semibold text-[#C4B5FD] mb-1.5">
                  Reviewer Explanation
                </div>
                <p className="text-sm text-[#EDE9FE] leading-relaxed">
                  {selected.reviewerExplanation}
                </p>
                {selected.reviewedAt && (
                  <div className="text-[11px] text-[#9B95BA] mt-2 tabular-nums">
                    Updated {formatDateTime(selected.reviewedAt)}
                  </div>
                )}
              </div>
            )}

            {selected.defangedUrl && (
              <div>
                <div className="text-xs font-medium text-[#9B95BA] mb-1.5">
                  Submitted URL (disabled for safety)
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
              <div>
                <div className="text-xs font-medium text-[#9B95BA] mb-2">Attached Evidence</div>
                <div className="space-y-2">
                  {selected.evidence.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.22)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Paperclip className="h-4 w-4 text-[#A78BFA] shrink-0" />
                        <span className="text-white truncate">{ev.originalName}</span>
                        <span className="text-[#7F7A9F] tabular-nums shrink-0">
                          {formatBytes(ev.sizeBytes)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingId === ev.id}
                        onClick={() => handleDownload(selected.id, ev.id, ev.originalName)}
                        className="inline-flex items-center gap-1.5 text-[#7DD3FC] hover:text-white font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{downloadingId === ev.id ? 'Saving...' : 'Download'}</span>
                      </button>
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
