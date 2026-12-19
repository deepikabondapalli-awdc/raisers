import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BellRing,
  BookOpen,
  FilePlus2,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AuthUser, DashboardSummary, UserRole } from '../../shared/types.ts';
import { apiRequest, formatDateShort } from '../lib/api.ts';
import { DefangedUrl, EmptyState, PageHeader, SkeletonRows } from './ui/Primitives.tsx';

interface StudentDashboardProps {
  user: AuthUser;
  onNavigate: (view: string) => void;
  refreshTick: number;
  hasCampusesConfigured: boolean;
}

export function StudentDashboard({
  user,
  onNavigate,
  refreshTick,
  hasCampusesConfigured,
}: StudentDashboardProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<DashboardSummary>('/api/dashboard/summary')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  const isStaff = user.role === UserRole.REVIEWER || user.role === UserRole.ADMIN;

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title={`Welcome, ${user.fullName.split(' ')[0]}`}
        description={
          user.campusName
            ? `${user.campusName}${user.branchName ? ` · ${user.branchName}` : ''}${user.studentYear ? ` · ${user.studentYear}` : ''}`
            : `Campus Shield overview for ${user.role === UserRole.ADMIN ? 'College Administrator' : 'Authorised Reviewer'}`
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="px-4 py-2 rounded-lg bg-[#382069] border border-[rgba(167,139,250,0.24)] text-sm font-medium text-white hover:border-[#38BDF8]/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              Scan Link or Message
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="px-4 py-2 rounded-lg bg-[#38BDF8] text-[#07111F] text-sm font-semibold hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
            >
              Report Threat
            </button>
          </>
        }
      />

      {!hasCampusesConfigured && user.role === UserRole.ADMIN && (
        <div className="rounded-xl bg-[#311B5C] border border-[#38BDF8]/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Finish configuring participating campuses and branches
            </h2>
            <p className="text-xs text-[#A8A3C7] mt-1 max-w-2xl leading-relaxed">
              No campus names or degree branches are pre-invented. Add your participating Aditya Degree College campuses (Andhra Pradesh &amp; Telangana), degree branches, and approved email domains or Student IDs so students can register and submit reports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-white text-sm font-semibold hover:bg-[#A78BFA] hover:text-[#221242] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Admin Console
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-sm text-[#FECDD3]">
          {error}
        </div>
      )}

      {/* KPI Strip — Full-width single-level grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('tracking')}
          className="text-left rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 hover:border-[#38BDF8]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#9B95BA]">Reports Submitted</div>
          <div className="font-display text-3xl font-bold text-white tabular-nums mt-2">
            {loading ? '—' : data?.stats.mySubmitted ?? 0}
          </div>
          <div className="text-xs text-[#7F7A9F] mt-2 flex items-center gap-1">
            <span>Track your submissions</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isStaff ? 'reviewer' : 'tracking')}
          className="text-left rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 hover:border-[#FBBF24]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#9B95BA]">
            {isStaff ? 'Queue Pending Review' : 'Reports Under Review'}
          </div>
          <div className="font-display text-3xl font-bold text-[#FBBF24] tabular-nums mt-2">
            {loading
              ? '—'
              : isStaff
                ? data?.stats.pendingQueueCount ?? 0
                : data?.stats.myUnderReview ?? 0}
          </div>
          <div className="text-xs text-[#7F7A9F] mt-2 flex items-center gap-1">
            <span>{isStaff ? 'Open reviewer queue' : 'Awaiting verification'}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          className="text-left rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 hover:border-[#FB7185]/40 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#9B95BA]">Confirmed Scam Alerts</div>
          <div className="font-display text-3xl font-bold text-[#FB7185] tabular-nums mt-2">
            {loading ? '—' : data?.stats.confirmedAlerts ?? 0}
          </div>
          <div className="text-xs text-[#7F7A9F] mt-2 flex items-center gap-1">
            <span>Verified campus board</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('community')}
          className="text-left rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 hover:border-[#8B5CF6]/50 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-[#9B95BA]">Clustered Suspicious URLs</div>
          <div className="font-display text-3xl font-bold text-[#A78BFA] tabular-nums mt-2">
            {loading ? '—' : data?.stats.clusteredThreats ?? 0}
          </div>
          <div className="text-xs text-[#7F7A9F] mt-2 flex items-center gap-1">
            <span>Anonymised patterns</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                14-Day Campus Activity
              </h2>
              <p className="text-xs text-[#9B95BA] mt-1">
                Submitted reports compared with reviewer-confirmed scam alerts
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#A5A0C4] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                Reports
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#8B5CF6]" />
                Alerts
              </span>
            </div>
          </div>

          <div className="h-64 w-full min-w-0 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.trend ?? []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="pdReportsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="pdAlertsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(216,180,254,0.12)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#8E88B0', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={2}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#8E88B0', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#301B5A',
                    border: '1px solid rgba(167,139,250,0.28)',
                    borderRadius: '10px',
                    color: '#F1EFFA',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="reports"
                  name="Reports"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fill="url(#pdReportsGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="alerts"
                  name="Confirmed Alerts"
                  stroke="#A78BFA"
                  strokeWidth={2}
                  fill="url(#pdAlertsGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 flex flex-col">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-white">
              Reported Categories
            </h2>
            <p className="text-xs text-[#9B95BA] mt-1">
              Distribution across all logged threat submissions
            </p>
          </div>

          {loading ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#7F7A9F]">
              Loading breakdown...
            </div>
          ) : (data?.categoryBreakdown.length ?? 0) === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <ScanSearch className="h-7 w-7 text-[#A99ACE] mb-2" />
              <p className="text-sm font-medium text-[#C9C4E4]">No reports logged yet</p>
              <p className="text-xs text-[#7F7A9F] mt-1 max-w-xs">
                Category trends populate automatically as students submit suspicious messages or links.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full min-w-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data?.categoryBreakdown ?? []}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(216,180,254,0.12)" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#8E88B0', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={118}
                    tick={{ fill: '#C9C4E4', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#301B5A',
                      border: '1px solid rgba(167,139,250,0.28)',
                      borderRadius: '10px',
                      color: '#F1EFFA',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Reports" fill="#8B5CF6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Verified Alerts + Cyber Safety Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[rgba(216,180,254,0.17)]">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#FB7185]" />
              <h2 className="font-display text-base font-semibold text-white">
                Recent Confirmed Campus Alerts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-[#7DD3FC] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              View alert board
            </button>
          </div>

          {loading ? (
            <SkeletonRows rows={3} />
          ) : (data?.recentAlerts.length ?? 0) === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No confirmed scam alerts published"
              description="Unverified student reports never appear here. Authorised reviewers publish alerts only after confirming a threat."
              actionLabel="Report a Suspicious Message"
              onAction={() => onNavigate('report')}
            />
          ) : (
            <div className="divide-y divide-[rgba(216,180,254,0.14)]">
              {data!.recentAlerts.map((alert) => (
                <div key={alert.id} className="px-6 py-4 hover:bg-[#361F66] transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[#9B95BA]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#FB7185]">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {alert.severity}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{alert.scamCategory}</span>
                        <span aria-hidden="true">·</span>
                        <span>{alert.stateName || alert.stateCode}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-white mt-1.5">{alert.title}</h3>
                      <p className="text-xs text-[#A5A0C4] mt-1 leading-relaxed line-clamp-2">
                        {alert.summary}
                      </p>
                      {alert.defangedIndicator && (
                        <div className="mt-2.5">
                          <DefangedUrl value={alert.defangedIndicator} />
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-[#7F7A9F] whitespace-nowrap tabular-nums shrink-0">
                      {formatDateShort(alert.publishedAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden flex flex-col">
          <div className="flex items-center gap-2 px-6 py-4 border-b border-[rgba(216,180,254,0.17)]">
            <BookOpen className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="font-display text-base font-semibold text-white">Cyber Safety Tips</h2>
          </div>

          <div className="divide-y divide-[rgba(216,180,254,0.14)]">
            {(data?.safetyTips ?? []).slice(0, 5).map((tip) => (
              <div key={tip.id} className="px-6 py-3.5">
                <div className="text-[11px] font-medium text-[#7DD3FC]">{tip.category}</div>
                <h3 className="text-sm font-medium text-white mt-0.5">{tip.title}</h3>
                <p className="text-xs text-[#9B95BA] mt-1 leading-relaxed">{tip.body}</p>
              </div>
            ))}
          </div>
          <div className="px-6 py-3.5 border-t border-[rgba(216,180,254,0.14)] mt-auto flex items-center justify-between gap-2 text-xs text-[#9B95BA]">
            <span>Encountered something suspicious?</span>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="inline-flex items-center gap-1.5 font-semibold text-[#7DD3FC] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Submit report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
