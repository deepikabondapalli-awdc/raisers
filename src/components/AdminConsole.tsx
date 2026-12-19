import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AdminOverview,
  ApprovedDomain,
  ApprovedStudentId,
  AuditLog,
  AuthUser,
  Branch,
  Campus,
  StateCode,
  UserRole,
  VerificationMode,
} from '../../shared/types.ts';
import { apiRequest, formatDateTime } from '../lib/api.ts';
import { PageHeader } from './ui/Primitives.tsx';

type AdminTab = 'campuses' | 'branches' | 'access' | 'users' | 'audit' | 'setup';

interface AdminConsoleProps {
  currentUser: AuthUser;
  onConfigChanged: () => Promise<void>;
}

export function AdminConsole({ currentUser, onConfigChanged }: AdminConsoleProps) {
  const [tab, setTab] = useState<AdminTab>('campuses');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [domains, setDomains] = useState<ApprovedDomain[]>([]);
  const [studentIds, setStudentIds] = useState<ApprovedStudentId[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [verificationMode, setVerificationMode] = useState<VerificationMode>(VerificationMode.EITHER);
  const [allowSelfReg, setAllowSelfReg] = useState(true);
  const [auditSearch, setAuditSearch] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form states
  const [campusState, setCampusState] = useState<StateCode>(StateCode.AP);
  const [campusName, setCampusName] = useState('');
  const [campusCode, setCampusCode] = useState('');
  const [campusDistrict, setCampusDistrict] = useState('');

  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchYears, setBranchYears] = useState(3);

  const [domainInput, setDomainInput] = useState('');
  const [domainCampusId, setDomainCampusId] = useState('');
  const [bulkIds, setBulkIds] = useState('');
  const [bulkCampusId, setBulkCampusId] = useState('');

  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'reviewer' | 'admin' | 'student'>('reviewer');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserCampusId, setNewUserCampusId] = useState('');

  const flash = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice(''), 4000);
  };

  const refreshAll = async () => {
    try {
      const [ov, cmp, brn, dom, sid, usr, st, aud] = await Promise.all([
        apiRequest<{ overview: AdminOverview }>('/api/admin/overview'),
        apiRequest<{ campuses: Campus[] }>('/api/admin/campuses'),
        apiRequest<{ branches: Branch[] }>('/api/admin/branches'),
        apiRequest<{ domains: ApprovedDomain[] }>('/api/admin/domains'),
        apiRequest<{ studentIds: ApprovedStudentId[] }>('/api/admin/student-ids'),
        apiRequest<{ users: AuthUser[] }>('/api/admin/users'),
        apiRequest<{ verificationMode: VerificationMode; allowSelfRegistration: boolean }>('/api/admin/settings'),
        apiRequest<{ logs: AuditLog[] }>(`/api/admin/audit-logs${auditSearch ? `?q=${encodeURIComponent(auditSearch)}` : ''}`),
      ]);
      setOverview(ov.overview);
      setCampuses(cmp.campuses);
      setBranches(brn.branches);
      setDomains(dom.domains);
      setStudentIds(sid.studentIds);
      setUsers(usr.users);
      setVerificationMode(st.verificationMode);
      setAllowSelfReg(st.allowSelfRegistration);
      setAuditLogs(aud.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    }
  };

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddCampus = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/campuses', {
        method: 'POST',
        body: JSON.stringify({
          stateCode: campusState,
          name: campusName.trim(),
          code: campusCode.trim(),
          district: campusDistrict.trim(),
        }),
      });
      setCampusName('');
      setCampusCode('');
      setCampusDistrict('');
      await refreshAll();
      await onConfigChanged();
      flash('Campus added and published to registration & report dropdowns.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add campus.');
    }
  };

  const handleToggleCampus = async (c: Campus) => {
    try {
      await apiRequest(`/api/admin/campuses/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !c.active }),
      });
      await refreshAll();
      await onConfigChanged();
      flash(`Campus "${c.name}" ${c.active ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/branches', {
        method: 'POST',
        body: JSON.stringify({
          name: branchName.trim(),
          code: branchCode.trim(),
          durationYears: Number(branchYears),
        }),
      });
      setBranchName('');
      setBranchCode('');
      await refreshAll();
      await onConfigChanged();
      flash('Degree branch added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add branch.');
    }
  };

  const handleToggleBranch = async (b: Branch) => {
    try {
      await apiRequest(`/api/admin/branches/${b.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !b.active }),
      });
      await refreshAll();
      await onConfigChanged();
      flash(`Branch "${b.name}" ${b.active ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/domains', {
        method: 'POST',
        body: JSON.stringify({
          domain: domainInput.trim(),
          campusId: domainCampusId || null,
        }),
      });
      setDomainInput('');
      await refreshAll();
      flash('Approved college email domain added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add domain.');
    }
  };

  const handleRemoveDomain = async (id: string) => {
    try {
      await apiRequest(`/api/admin/domains/${id}`, { method: 'DELETE' });
      await refreshAll();
      flash('Domain removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed.');
    }
  };

  const handleBulkStudentIds = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ added: number; submitted: number }>('/api/admin/student-ids', {
        method: 'POST',
        body: JSON.stringify({
          rawIds: bulkIds,
          campusId: bulkCampusId || null,
        }),
      });
      setBulkIds('');
      await refreshAll();
      flash(`Added ${res.added} new approved Student ID(s) out of ${res.submitted} submitted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import Student IDs.');
    }
  };

  const handleRemoveStudentId = async (id: string) => {
    try {
      await apiRequest(`/api/admin/student-ids/${id}`, { method: 'DELETE' });
      await refreshAll();
      flash('Student ID removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed.');
    }
  };

  const handleSaveSettings = async (nextMode: VerificationMode, nextAllow: boolean) => {
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ verificationMode: nextMode, allowSelfRegistration: nextAllow }),
      });
      setVerificationMode(nextMode);
      setAllowSelfReg(nextAllow);
      await onConfigChanged();
      flash('Verification settings updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newUserName.trim(),
          email: newUserEmail.trim(),
          role: newUserRole,
          password: newUserPassword,
          campusId: newUserCampusId || null,
        }),
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      await refreshAll();
      flash(`Created ${newUserRole} account.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    }
  };

  const handleToggleUser = async (u: AuthUser) => {
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !u.active }),
      });
      await refreshAll();
      flash(`Account ${u.active ? 'deactivated' : 'reactivated'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update account.');
    }
  };

  const handleAuditFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ logs: AuditLog[] }>(
        `/api/admin/audit-logs${auditSearch.trim() ? `?q=${encodeURIComponent(auditSearch.trim())}` : ''}`
      );
      setAuditLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not filter audit logs.');
    }
  };

  return (
    <div className="space-y-8 animate-view-in">
      <PageHeader
        title="Admin Console"
        description="Configure participating Aditya Degree College campuses (Andhra Pradesh & Telangana), degree branches, student verification rules, authorised staff accounts, and security audit logs."
      />

      {/* Compact Overview Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['Active Campuses', overview?.activeCampusesCount ?? 0],
          ['Active Branches', overview?.activeBranchesCount ?? 0],
          ['Approved Domains', overview?.domainsCount ?? 0],
          ['Approved Student IDs', overview?.studentIdsCount ?? 0],
          ['Audit Events', overview?.auditLogsCount ?? 0],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] px-4 py-3.5"
          >
            <div className="text-[11px] text-[#9B95BA]">{label}</div>
            <div className="font-display text-2xl font-bold text-white tabular-nums mt-1">
              {value}
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-x-auto">
        {(
          [
            ['campuses', 'Campuses'],
            ['branches', 'Degree Branches'],
            ['access', 'Verification & IDs'],
            ['users', 'Accounts'],
            ['audit', 'Audit Logs'],
            ['setup', 'Setup Guide'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setError('');
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === id ? 'bg-[#472A80] text-white' : 'text-[#9B95BA] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-lg bg-[#34D399]/10 border border-[#34D399]/35 px-4 py-3 text-xs text-[#D1FAE5] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#34D399] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-4 py-3 text-xs text-[#FECDD3] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-[#FB7185] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB: CAMPUSES */}
      {tab === 'campuses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddCampus}
            className="lg:col-span-4 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-white">Add Participating Campus</h2>
            <div>
              <label className="block text-xs text-[#C9C4E4] mb-1">State</label>
              <select
                value={campusState}
                onChange={(e) => setCampusState(e.target.value as StateCode)}
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
              >
                <option value={StateCode.AP}>Andhra Pradesh</option>
                <option value={StateCode.TS}>Telangana</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#C9C4E4] mb-1">Official Campus Name</label>
              <input
                type="text"
                required
                value={campusName}
                onChange={(e) => setCampusName(e.target.value)}
                placeholder="Enter official campus name"
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#C9C4E4] mb-1">Short Code</label>
                <input
                  type="text"
                  required
                  value={campusCode}
                  onChange={(e) => setCampusCode(e.target.value)}
                  placeholder="Unique code"
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs font-mono text-white placeholder-[#9E8EC4]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#C9C4E4] mb-1">District / City</label>
                <input
                  type="text"
                  value={campusDistrict}
                  onChange={(e) => setCampusDistrict(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-semibold hover:bg-[#7DD3FC] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Campus</span>
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
            {campuses.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#9B95BA]">
                No campuses configured yet. Add your participating Aditya Degree College campuses in Andhra Pradesh and Telangana using the form.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] text-[#8E88B0]">
                      <th className="py-3 px-5">Campus</th>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">State</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(216,180,254,0.12)]">
                    {campuses.map((c) => (
                      <tr key={c.id} className="hover:bg-[#361F66]">
                        <td className="py-3 px-5 font-medium text-white">
                          {c.name}
                          {c.district && <div className="text-[11px] text-[#8E88B0] font-normal">{c.district}</div>}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#7DD3FC]">{c.code}</td>
                        <td className="py-3 px-4 text-[#C9C4E4]">{c.stateName || c.stateCode}</td>
                        <td className="py-3 px-4">
                          <span className={c.active ? 'text-[#34D399]' : 'text-[#8E88B0]'}>
                            {c.active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleCampus(c)}
                            className="text-[#A5A0C4] hover:text-white cursor-pointer"
                          >
                            {c.active ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: BRANCHES */}
      {tab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddBranch}
            className="lg:col-span-4 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-white">Add Degree Branch</h2>
            <div>
              <label className="block text-xs text-[#C9C4E4] mb-1">Branch Name</label>
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Enter official degree branch"
                className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#C9C4E4] mb-1">Branch Code</label>
                <input
                  type="text"
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="Unique code"
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs font-mono text-white placeholder-[#9E8EC4]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#C9C4E4] mb-1">Duration (Years)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={branchYears}
                  onChange={(e) => setBranchYears(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-semibold hover:bg-[#7DD3FC] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Branch</span>
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
            {branches.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#9B95BA]">
                No degree branches configured yet. Add official branches from your college curriculum.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] text-[#8E88B0]">
                      <th className="py-3 px-5">Branch</th>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4 text-right">Duration</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(216,180,254,0.12)]">
                    {branches.map((b) => (
                      <tr key={b.id} className="hover:bg-[#361F66]">
                        <td className="py-3 px-5 font-medium text-white">{b.name}</td>
                        <td className="py-3 px-4 font-mono text-[#7DD3FC]">{b.code}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-[#C9C4E4]">
                          {b.durationYears} yrs
                        </td>
                        <td className="py-3 px-4">
                          <span className={b.active ? 'text-[#34D399]' : 'text-[#8E88B0]'}>
                            {b.active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleBranch(b)}
                            className="text-[#A5A0C4] hover:text-white cursor-pointer"
                          >
                            {b.active ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: VERIFICATION & STUDENT IDS */}
      {tab === 'access' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-white">Student Verification Mode</h2>
              <p className="text-xs text-[#9B95BA] mt-1">
                Control whether new students verify via approved college email domain, approved Student ID, or either.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={verificationMode}
                onChange={(e) => handleSaveSettings(e.target.value as VerificationMode, allowSelfReg)}
                className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
              >
                <option value={VerificationMode.EITHER}>Email Domain or Student ID</option>
                <option value={VerificationMode.EMAIL_DOMAIN}>Approved Email Domain Only</option>
                <option value={VerificationMode.STUDENT_ID}>Approved Student ID Only</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs text-[#C9C4E4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSelfReg}
                  onChange={(e) => handleSaveSettings(verificationMode, e.target.checked)}
                  className="accent-[#38BDF8]"
                />
                <span>Allow student self-registration</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Approved Domains */}
            <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">Approved College Email Domains</h3>
              <form onSubmit={handleAddDomain} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="college.edu.in"
                  className="flex-1 rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs font-mono text-white placeholder-[#9E8EC4]"
                />
                <select
                  value={domainCampusId}
                  onChange={(e) => setDomainCampusId(e.target.value)}
                  className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-2.5 py-2 text-xs text-white"
                >
                  <option value="">All campuses</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-semibold hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
                >
                  Add
                </button>
              </form>

              <div className="divide-y divide-[rgba(216,180,254,0.12)] text-xs">
                {domains.length === 0 ? (
                  <p className="py-4 text-[#7F7A9F]">No domains added yet.</p>
                ) : (
                  domains.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-mono text-[#7DD3FC]">@{d.domain}</span>
                        <span className="text-[#8E88B0] ml-2">
                          {d.campusName || 'All participating campuses'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDomain(d.id)}
                        className="text-[#8E88B0] hover:text-[#FB7185] cursor-pointer"
                        aria-label={`Remove ${d.domain}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Approved Student IDs */}
            <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-white">Approved Student IDs</h3>
              <form onSubmit={handleBulkStudentIds} className="space-y-3">
                <textarea
                  rows={3}
                  required
                  value={bulkIds}
                  onChange={(e) => setBulkIds(e.target.value)}
                  placeholder="Paste approved Student IDs separated by commas, spaces, or new lines"
                  className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs font-mono text-white placeholder-[#9E8EC4]"
                />
                <div className="flex items-center gap-2">
                  <select
                    value={bulkCampusId}
                    onChange={(e) => setBulkCampusId(e.target.value)}
                    className="flex-1 rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
                  >
                    <option value="">Any participating campus</option>
                    {campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-white text-xs font-semibold hover:bg-[#A78BFA] hover:text-[#221242] cursor-pointer whitespace-nowrap"
                  >
                    Import IDs
                  </button>
                </div>
              </form>

              <div className="max-h-60 overflow-y-auto divide-y divide-[rgba(216,180,254,0.12)] text-xs">
                {studentIds.length === 0 ? (
                  <p className="py-4 text-[#7F7A9F]">No approved Student IDs uploaded yet.</p>
                ) : (
                  studentIds.map((sid) => (
                    <div key={sid.id} className="flex items-center justify-between gap-2 py-2">
                      <div>
                        <span className="font-mono text-white">{sid.studentId}</span>
                        <span className="text-[#8E88B0] ml-2">
                          {sid.campusName || 'Any campus'} · {sid.claimedByUserId ? 'Registered' : 'Available'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStudentId(sid.id)}
                        className="text-[#8E88B0] hover:text-[#FB7185] cursor-pointer"
                        aria-label={`Remove ${sid.studentId}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ACCOUNTS */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateUser}
            className="lg:col-span-4 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-5 space-y-3.5"
          >
            <h2 className="font-display text-base font-semibold text-white">Provision Staff Account</h2>
            <input
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Full name"
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4]"
            />
            <input
              type="email"
              required
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="Official email address"
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4]"
            />
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as 'reviewer' | 'admin' | 'student')}
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
            >
              <option value="reviewer">Authorised Reviewer</option>
              <option value="admin">College Admin</option>
              <option value="student">Student</option>
            </select>
            <select
              value={newUserCampusId}
              onChange={(e) => setNewUserCampusId(e.target.value)}
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white"
            >
              <option value="">All participating campuses</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="password"
              required
              minLength={10}
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
              placeholder="Temporary password (min 10 chars)"
              className="w-full rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-xs text-white placeholder-[#9E8EC4]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#38BDF8] text-[#07111F] text-xs font-semibold hover:bg-[#7DD3FC] cursor-pointer"
            >
              Create Account
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] text-[#8E88B0]">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Campus</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(216,180,254,0.12)]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#361F66]">
                      <td className="py-3 px-5">
                        <div className="font-medium text-white">{u.fullName}</div>
                        <div className="text-[11px] text-[#8E88B0]">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 capitalize text-[#7DD3FC] font-medium">
                        {u.role === UserRole.ADMIN ? 'College Admin' : u.role}
                      </td>
                      <td className="py-3 px-4 text-[#C9C4E4]">{u.campusName || 'All'}</td>
                      <td className="py-3 px-4">
                        <span className={u.active ? 'text-[#34D399]' : 'text-[#FB7185]'}>
                          {u.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right">
                        {u.id !== currentUser.id ? (
                          <button
                            type="button"
                            onClick={() => handleToggleUser(u)}
                            className="text-[#A5A0C4] hover:text-white cursor-pointer"
                          >
                            {u.active ? 'Disable' : 'Enable'}
                          </button>
                        ) : (
                          <span className="text-[#A99ACE]">You</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] overflow-hidden">
          <form
            onSubmit={handleAuditFilter}
            className="px-5 py-4 border-b border-[rgba(216,180,254,0.17)] flex flex-wrap items-center justify-between gap-3"
          >
            <h2 className="font-display text-sm font-semibold text-white">Immutable Security Audit Trail</h2>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter by action, email, or summary"
                className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.26)] px-3 py-1.5 text-xs text-white placeholder-[#9E8EC4] w-64"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#472A80] text-xs font-medium text-white hover:bg-[#553399] cursor-pointer"
              >
                Filter
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[rgba(216,180,254,0.17)] text-[11px] text-[#8E88B0]">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(216,180,254,0.12)]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#361F66]">
                    <td className="py-3 px-5 font-mono text-[11px] text-[#8E88B0] tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-white">{log.actorEmail || 'System'}</span>
                      <span className="text-[#7F7A9F] ml-1.5 capitalize">({log.actorRole})</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#7DD3FC] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 px-5 text-[#CFCBE6]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: SETUP GUIDE */}
      {tab === 'setup' && (
        <div className="rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] p-6 space-y-5 text-xs text-[#CFCBE6] leading-relaxed max-w-4xl">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Platform Architecture &amp; Setup Checklist</h2>
            <p className="text-[#9B95BA] mt-1">
              Complete deployment details and relational schema are stored in <code className="font-mono text-[#7DD3FC]">SETUP.md</code> and <code className="font-mono text-[#7DD3FC]">database/schema.sql</code>.
            </p>
          </div>
          <ol className="list-decimal pl-5 space-y-2.5">
            <li><strong className="text-white">Configure campuses:</strong> Add participating Aditya Degree College campuses under Andhra Pradesh or Telangana in the <em>Campuses</em> tab.</li>
            <li><strong className="text-white">Configure degree branches:</strong> Add official branches in the <em>Degree Branches</em> tab.</li>
            <li><strong className="text-white">Enable student verification:</strong> Add approved college email domains and/or bulk-import approved Student IDs in <em>Verification &amp; IDs</em>.</li>
            <li><strong className="text-white">Create reviewers:</strong> Provision authorised Reviewer accounts in the <em>Accounts</em> tab so threats can be triaged and verified alerts published.</li>
            <li><strong className="text-white">Optional environment overrides:</strong> Set <code className="font-mono text-[#7DD3FC]">PHISHDESK_DB_PATH</code>, <code className="font-mono text-[#7DD3FC]">PHISHDESK_UPLOAD_DIR</code>, <code className="font-mono text-[#7DD3FC]">ADMIN_BOOTSTRAP_EMAIL</code>, and <code className="font-mono text-[#7DD3FC]">ADMIN_BOOTSTRAP_PASSWORD</code> in server secrets.</li>
          </ol>
          <div className="rounded-lg bg-[#221242] border border-[rgba(216,180,254,0.20)] p-4 text-[11px] text-[#9B95BA] space-y-1">
            <div><strong className="text-white">Database:</strong> Embedded SQLite relational database with WAL mode, foreign keys, and parameterized queries (portable to PostgreSQL via <code className="font-mono">database/schema.sql</code>).</div>
            <div><strong className="text-white">Evidence storage:</strong> Signature-verified uploads stored outside the web root with random UUID filenames and RBAC-gated attachment downloads.</div>
            <div><strong className="text-white">Authentication:</strong> Per-user salted scrypt password hashing and hashed opaque Bearer session tokens kept in memory.</div>
          </div>
        </div>
      )}
    </div>
  );
}
