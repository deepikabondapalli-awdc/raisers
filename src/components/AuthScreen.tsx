import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Lock,
  Shield,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { AuthUser, PublicConfig, StateCode, UserRole } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { BrandMark } from './ui/Primitives.tsx';

const HERO_IMG = '/src/assets/images/hero_campus_shield_1797658722546.jpg';

type AuthMode = 'login' | 'register' | 'setup';

interface AuthScreenProps {
  config: PublicConfig;
  initialMode?: AuthMode;
  onBackHome?: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onConfigRefresh: () => Promise<void>;
}

export function AuthScreen({ config, initialMode, onBackHome, onAuthenticated, onConfigRefresh }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode || (config.needsAdminSetup ? 'setup' : 'login'));
  const [roleTab, setRoleTab] = useState<UserRole>(UserRole.STUDENT);
  const [imgFailed, setImgFailed] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [stateCode, setStateCode] = useState<StateCode>(StateCode.AP);
  const [campusId, setCampusId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [studentYear, setStudentYear] = useState(config.studentYears[0] || '1st Year');

  // First-run admin setup fields
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const campusesForState = useMemo(
    () => config.campuses.filter((c) => c.stateCode === stateCode),
    [config.campuses, stateCode]
  );

  const selectedCampusValid = campusesForState.some((c) => c.id === campusId);
  const effectiveCampusId = selectedCampusValid ? campusId : campusesForState[0]?.id || '';
  const effectiveBranchId = config.branches.some((b) => b.id === branchId)
    ? branchId
    : config.branches[0]?.id || '';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          expectedRole: roleTab,
        }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!effectiveCampusId || !effectiveBranchId) {
      setError('A participating campus and degree branch must be configured by your administrator first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          studentId: studentId.trim(),
          password: regPassword,
          stateCode,
          campusId: effectiveCampusId,
          branchId: effectiveBranchId,
          studentYear,
        }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName: adminName.trim(),
          email: adminEmail.trim(),
          password: adminPassword,
        }),
      });
      await onConfigRefresh();
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const verificationHint =
    config.verificationMode === 'email_domain'
      ? 'Requires an approved college email domain configured by your administrator.'
      : config.verificationMode === 'student_id'
        ? 'Requires an approved Student ID pre-registered by your campus administrator.'
        : 'Requires either an approved college email domain or an approved Student ID.';

  return (
    <div className="min-h-screen bg-transparent grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Hero Visual Column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-[#1B0E36] border-r border-[rgba(216,180,254,0.20)] flex-col justify-between p-12">
        {!imgFailed ? (
          <img
            src={HERO_IMG}
            alt="Layered dark glass cybersecurity shield monolith"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_35%_35%,rgba(56,189,248,0.22),transparent_55%),radial-gradient(circle_at_75%_65%,rgba(139,92,246,0.26),transparent_60%),linear-gradient(140deg,#221242,#181230)]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#221242] via-[#221242]/55 to-[#221242]/45"
        />

        <div className="relative z-10">
          <BrandMark size="hero" />
        </div>

        <div className="relative z-10 max-w-2xl">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#7DD3FC] mb-3.5">
            Andhra Pradesh · Telangana · Participating Degree Campuses
          </p>
          <h1 className="font-display text-3xl sm:text-4xl xl:text-[46px] font-extrabold leading-[1.12] tracking-tight text-white drop-shadow-[0_2px_20px_rgba(56,189,248,0.18)]">
            Protecting Every Aditya Degree College Campus from{' '}
            <span className="bg-gradient-to-r from-[#38BDF8] via-[#A78BFA] to-[#E879F9] bg-clip-text text-transparent">
              Phishing Attacks, Fake Links &amp; Online Scams
            </span>
          </h1>
          <div className="h-1 w-28 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#8B5CF6] to-transparent mt-5" />
          <p className="text-[15px] text-[#E2DCF5] mt-5 leading-relaxed max-w-xl">
            Inspect suspicious links safely without opening them, report threats privately, track reviewer verification, and broadcast confirmed alerts across every participating branch and campus.
          </p>

          <div className="grid grid-cols-3 gap-6 mt-10 pt-8 border-t border-white/15">
            <div>
              <div className="font-display text-base font-semibold text-white">Safe inspection</div>
              <div className="text-xs text-[#B8B2D6] mt-1">Zero automatic link fetching</div>
            </div>
            <div>
              <div className="font-display text-base font-semibold text-white">Verified alerts</div>
              <div className="text-xs text-[#B8B2D6] mt-1">Published only after review</div>
            </div>
            <div>
              <div className="font-display text-base font-semibold text-white">Student privacy</div>
              <div className="text-xs text-[#B8B2D6] mt-1">Anonymised community clusters</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-transparent">
        <div className="w-full max-w-md mx-auto">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="mb-5 text-xs font-medium text-[#C4B5E8] hover:text-white cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>← Back to Home</span>
            </button>
          )}
          <div className="lg:hidden mb-8">
            <BrandMark size="hero" />
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#2B1852] border border-[rgba(216,180,254,0.20)] mb-7">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[#422778] text-white'
                  : 'text-[#9B95BA] hover:text-white'
              }`}
            >
              Sign In
            </button>
            {config.allowSelfRegistration && (
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-[#422778] text-white'
                    : 'text-[#9B95BA] hover:text-white'
                }`}
              >
                Student Register
              </button>
            )}
            {config.needsAdminSetup && (
              <button
                type="button"
                onClick={() => {
                  setMode('setup');
                  setError('');
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'setup'
                    ? 'bg-[#38BDF8]/20 text-[#7DD3FC]'
                    : 'text-[#7DD3FC]/80 hover:text-[#7DD3FC]'
                }`}
              >
                Admin Setup
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg bg-[#FB7185]/10 border border-[#FB7185]/30 px-3.5 py-3 text-xs text-[#FECDD3] leading-relaxed"
            >
              <AlertCircle className="h-4 w-4 text-[#FB7185] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-5 animate-view-in">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Sign in to PhishDesk</h2>
                <p className="text-sm text-[#9B95BA] mt-1">
                  Choose your portal role and verify with your college account.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    [UserRole.STUDENT, 'Student'],
                    [UserRole.REVIEWER, 'Reviewer'],
                    [UserRole.ADMIN, 'College Admin'],
                  ] as const
                ).map(([role, label]) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      setRoleTab(role);
                      setError('');
                    }}
                    className={`py-2 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      roleTab === role
                        ? 'bg-[#38BDF8]/12 border-[#38BDF8]/50 text-[#7DD3FC]'
                        : 'bg-[#2B1852] border-[rgba(216,180,254,0.20)] text-[#9B95BA] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                  {roleTab === UserRole.STUDENT ? 'College Email or Approved Student ID' : 'Official Email Address'}
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={roleTab === UserRole.STUDENT ? 'name@college.edu.in or Student ID' : 'reviewer@college.edu.in'}
                  autoComplete="username"
                  className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8] transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8] transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#38BDF8] text-[#07111F] font-semibold text-sm hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {config.needsAdminSetup && (
                <div className="rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.22)] p-4 text-xs text-[#C9C4E4] leading-relaxed">
                  First-time deployment detected. Switch to{' '}
                  <button
                    type="button"
                    onClick={() => setMode('setup')}
                    className="text-[#7DD3FC] font-semibold underline cursor-pointer"
                  >
                    Admin Setup
                  </button>{' '}
                  to create the initial College Admin account and configure campuses and branches.
                </div>
              )}
            </form>
          )}

          {/* STUDENT REGISTRATION */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4 animate-view-in">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Student Verification</h2>
                <p className="text-xs text-[#9B95BA] mt-1 leading-relaxed">{verificationHint}</p>
              </div>

              {config.campuses.length === 0 || config.branches.length === 0 ? (
                <div className="rounded-lg bg-[#2B1852] border border-[#FBBF24]/30 p-4 text-xs text-[#FDE68A] leading-relaxed">
                  Participating campus names and degree branches have not been configured yet. Please sign in as College Admin to add campuses and branches before registering students.
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">State</label>
                  <select
                    value={stateCode}
                    onChange={(e) => {
                      setStateCode(e.target.value as StateCode);
                      setCampusId('');
                    }}
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white focus:border-[#38BDF8]"
                  >
                    {config.states.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Student Year</label>
                  <select
                    value={studentYear}
                    onChange={(e) => setStudentYear(e.target.value)}
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white focus:border-[#38BDF8]"
                  >
                    {config.studentYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">
                    Aditya Degree College Campus
                  </label>
                  <select
                    value={effectiveCampusId}
                    onChange={(e) => setCampusId(e.target.value)}
                    disabled={campusesForState.length === 0}
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white disabled:opacity-50 focus:border-[#38BDF8]"
                  >
                    {campusesForState.length === 0 ? (
                      <option value="">No campuses configured for this state yet</option>
                    ) : (
                      campusesForState.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.district ? `— ${c.district}` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Degree Branch</label>
                  <select
                    value={effectiveBranchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    disabled={config.branches.length === 0}
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white disabled:opacity-50 focus:border-[#38BDF8]"
                  >
                    {config.branches.length === 0 ? (
                      <option value="">No branches configured yet</option>
                    ) : (
                      config.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">College Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@domain.edu.in"
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">
                    Student ID {config.verificationMode === 'student_id' ? '(required)' : '(optional)'}
                  </label>
                  <input
                    type="text"
                    required={config.verificationMode === 'student_id'}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="Approved ID"
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#C9C4E4] mb-1">
                    Create PhishDesk Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Choose a unique password"
                    autoComplete="new-password"
                    className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3 py-2 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || config.campuses.length === 0 || config.branches.length === 0}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#38BDF8] text-[#07111F] font-semibold text-sm hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>{submitting ? 'Verifying & creating account...' : 'Create Student Account'}</span>
              </button>
            </form>
          )}

          {/* ONE-TIME FIRST-RUN ADMIN SETUP */}
          {mode === 'setup' && config.needsAdminSetup && (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4 animate-view-in">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Initial Admin Setup</h2>
                <p className="text-xs text-[#9B95BA] mt-1.5 leading-relaxed">
                  Create the first College Administrator account to configure participating Aditya Degree College campuses, branches, approved domains, Student IDs, and reviewer accounts. This one-time setup locks automatically after completion.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Administrator Name</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@college.edu.in"
                  className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C9C4E4] mb-1">
                  Administrator Password (min 10 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Strong unique password"
                  autoComplete="new-password"
                  className="w-full rounded-lg bg-[#2B1852] border border-[rgba(216,180,254,0.26)] px-3.5 py-2.5 text-sm text-white placeholder-[#A394C9] focus:border-[#38BDF8]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#8B5CF6] text-white font-semibold text-sm hover:bg-[#A78BFA] hover:text-[#221242] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{submitting ? 'Claiming admin account...' : 'Claim Administrator Account'}</span>
              </button>
            </form>
          )}

          <div className="mt-8 pt-5 border-t border-[rgba(216,180,254,0.17)] flex items-start gap-2.5 text-[11px] text-[#7F7A9F] leading-relaxed">
            <Shield className="h-4 w-4 text-[#8B5CF6] shrink-0 mt-0.5" />
            <span>
              PhishDesk never requests your banking details, UPI PINs, or email OTPs. Only authorised campus reviewers can publish confirmed scam alerts.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
