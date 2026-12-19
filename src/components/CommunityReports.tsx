import React, { useEffect, useState } from 'react';
import { Lock, Users } from 'lucide-react';
import { CommunityCluster, StateCode } from '../../shared/types.ts';
import { apiRequest, formatDateShort } from '../lib/api.ts';
import {
  DefangedUrl,
  EmptyState,
  PageHeader,
  SkeletonRows,
  StatusText,
  VerdictText,
} from './ui/Primitives.tsx';

interface CommunityReportsProps {
  onNavigate: (view: string) => void;
  refreshTick: number;
}

export function CommunityReports({ onNavigate, refreshTick }: CommunityReportsProps) {
  const [clusters, setClusters] = useState<CommunityCluster[]>([]);
  const [stateFilter, setStateFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const q = stateFilter ? `?state=${encodeURIComponent(stateFilter)}` : '';
    apiRequest<{ clusters: CommunityCluster[] }>(`/api/community/clusters${q}`)
      .then((res) => {
        if (active) setClusters(res.clusters);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load community reports.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stateFilter, refreshTick]);

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="Community Reports"
        description="Reports containing the same normalised suspicious URL are grouped together so students can spot recurring campaigns early without exposing personal information."
        actions={
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.20)]">
            {[
              ['', 'All States'],
              [StateCode.AP, 'Andhra Pradesh'],
              [StateCode.TS, 'Telangana'],
            ].map(([code, label]) => (
              <button
                key={code || 'all'}
                type="button"
                onClick={() => setStateFilter(code)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  stateFilter === code
                    ? 'bg-[#472A80] text-white'
                    : 'text-[#9B95BA] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="rounded-xl bg-[#311B5C] border border-[rgba(216,180,254,0.26)] px-4 py-3.5 flex items-center gap-3 text-xs text-[#C9C4E4]">
        <Lock className="h-4 w-4 text-[#A78BFA] shrink-0" />
        <span>
          <strong className="text-white">Privacy protection active:</strong> Student names, emails, and Student IDs are never shown on this page. Only aggregated counts and defanged URL indicators appear here. Unverified entries are not confirmed scam alerts.
        </span>
      </div>

      {error && (
        <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-xs text-[#FECDD3]">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
        {loading ? (
          <SkeletonRows rows={4} />
        ) : clusters.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No grouped URL reports yet"
            description="Once students report messages containing suspicious links, matching URLs will automatically cluster here with reporter counts."
            actionLabel="Report a Suspicious URL"
            onAction={() => onNavigate('report')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] font-medium text-[#8E88B0]">
                  <th className="py-3 px-6">Grouped Suspicious URL (disabled)</th>
                  <th className="py-3 px-4 text-right">Students</th>
                  <th className="py-3 px-4 text-right">Reports</th>
                  <th className="py-3 px-4 text-right">Campuses</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-6 text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(216,180,254,0.12)] text-xs">
                {clusters.map((c) => (
                  <tr key={c.urlHash} className="hover:bg-[#361F66] transition-colors">
                    <td className="py-4 px-6 max-w-md">
                      <DefangedUrl value={c.defangedUrl} />
                      <div className="text-[11px] text-[#8E88B0] mt-1.5">
                        {c.categories.slice(0, 2).join(' · ')}
                        {c.affectedStates.length > 0 && ` · ${c.affectedStates.join(', ')}`}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-mono font-semibold text-[#38BDF8] tabular-nums whitespace-nowrap">
                      {c.uniqueStudentCount}
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-white tabular-nums whitespace-nowrap">
                      {c.reportCount}
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-[#C9C4E4] tabular-nums whitespace-nowrap">
                      {c.campusCount}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        <VerdictText verdict={c.highestVerdict} />
                        <div>
                          <StatusText status={c.latestStatus} />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-right text-[#8E88B0] tabular-nums whitespace-nowrap">
                      {formatDateShort(c.lastReportedAt)}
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
