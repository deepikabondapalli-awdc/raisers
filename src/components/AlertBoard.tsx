import React, { useEffect, useMemo, useState } from 'react';
import { Archive, BellRing, RotateCcw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AuthUser, CampusAlert, PublicConfig, StateCode, UserRole } from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { DefangedUrl, EmptyState, PageHeader, SkeletonRows } from './ui/Primitives.tsx';

interface AlertBoardProps {
  user: AuthUser;
  config: PublicConfig;
  refreshTick: number;
  onChanged: () => void;
}

export function AlertBoard({ user, config, refreshTick, onChanged }: AlertBoardProps) {
  const isStaff = user.role === UserRole.REVIEWER || user.role === UserRole.ADMIN;

  const [alerts, setAlerts] = useState<CampusAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [stateFilter, setStateFilter] = useState('');
  const [campusId, setCampusId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const filteredCampuses = useMemo(
    () => (stateFilter ? config.campuses.filter((c) => c.stateCode === (stateFilter as StateCode)) : config.campuses),
    [config.campuses, stateFilter]
  );

  const loadAlerts = () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (stateFilter) params.set('state', stateFilter);
    if (campusId) params.set('campusId', campusId);
    if (branchId) params.set('branchId', branchId);
    if (category) params.set('category', category);
    if (query.trim()) params.set('q', query.trim());
    if (isStaff && showArchived) params.set('includeArchived', 'true');

    apiRequest<{ alerts: CampusAlert[] }>(`/api/alerts?${params.toString()}`)
      .then((res) => setAlerts(res.alerts))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load alerts.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateFilter, campusId, branchId, category, showArchived, refreshTick]);

  const handleToggleAlert = async (alert: CampusAlert) => {
    const nextStatus = alert.status === 'published' ? 'archived' : 'published';
    try {
      await apiRequest(`/api/reviewer/alerts/${alert.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      loadAlerts();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update alert.');
    }
  };

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="Campus Alert Board"
        description="Verified scam alerts confirmed by authorised campus reviewers across participating Aditya Degree Colleges in Andhra Pradesh and Telangana."
      />

      {/* Filter Grid */}
      <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setCampusId('');
          }}
          className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.24)] px-3 py-2 text-xs text-white focus:border-[#38BDF8]"
        >
          <option value="">All States (AP &amp; TS)</option>
          {config.states.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={campusId}
          onChange={(e) => setCampusId(e.target.value)}
          className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.24)] px-3 py-2 text-xs text-white focus:border-[#38BDF8]"
        >
          <option value="">All Campuses</option>
          {filteredCampuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.24)] px-3 py-2 text-xs text-white focus:border-[#38BDF8]"
        >
          <option value="">All Branches</option>
          {config.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.24)] px-3 py-2 text-xs text-white focus:border-[#38BDF8]"
        >
          <option value="">All Categories</option>
          {config.scamCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadAlerts();
          }}
          className="relative"
        >
          <Search className="h-3.5 w-3.5 text-[#7F7A9F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search alerts..."
            className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.24)] pl-8 pr-3 py-2 text-xs text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
          />
        </form>
      </div>

      {isStaff && (
        <div className="flex items-center justify-end">
          <label className="inline-flex items-center gap-2 text-xs text-[#A5A0C4] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#38BDF8]"
            />
            <span>Include archived alerts</span>
          </label>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-xs text-[#FECDD3]">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
        {loading ? (
          <SkeletonRows rows={3} />
        ) : alerts.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No verified alerts match these filters"
            description="Only reviewer-confirmed scam reports are published to the Campus Alert Board. Unverified reports stay private inside the review queue."
          />
        ) : (
          <div className="divide-y divide-[rgba(216,180,254,0.17)]">
            {alerts.map((alert) => (
              <article key={alert.id} className="p-6 space-y-3 hover:bg-[#311B5C] transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#9B95BA]">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        alert.severity === 'Critical' ? 'text-[#FB7185]' : 'text-[#FBBF24]'
                      }`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {alert.severity} · Verified Scam
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{alert.scamCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span>{alert.stateName || alert.stateCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{alert.campusName || 'All Participating Campuses'}</span>
                    {alert.branchName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{alert.branchName}</span>
                      </>
                    )}
                    {alert.status === 'archived' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#8E88B0] font-medium">Archived</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8E88B0] tabular-nums whitespace-nowrap">
                    {formatDateTime(alert.publishedAt)}
                  </div>
                </div>

                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-[#38BDF8] shrink-0" />
                  <span>{alert.title}</span>
                </h2>

                <p className="text-sm text-[#CFCBE6] leading-relaxed max-w-3xl">{alert.summary}</p>

                {alert.defangedIndicator && (
                  <div>
                    <div className="text-[11px] font-medium text-[#8E88B0] mb-1">
                      Indicator (defanged — do not visit)
                    </div>
                    <DefangedUrl value={alert.defangedIndicator} />
                  </div>
                )}

                <div className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.20)] px-4 py-3 text-xs text-[#C9C4E4] leading-relaxed">
                  <strong className="text-[#38BDF8] font-semibold">Recommended action: </strong>
                  {alert.safetyAdvice}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#8E88B0]">
                  <span className="tabular-nums">
                    Related reports grouped: <strong className="text-white">{alert.reportCount}</strong>
                  </span>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => handleToggleAlert(alert)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A5A0C4] hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      {alert.status === 'published' ? (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          <span>Archive Alert</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Republish Alert</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
