import React, { useCallback, useEffect, useState } from 'react';
import { AuthUser, PublicConfig, UserRole } from '../shared/types.ts';
import { apiRequest, setAuthToken, setOnUnauthorized } from './lib/api.ts';
import { AdminConsole } from './components/AdminConsole.tsx';
import { AlertBoard } from './components/AlertBoard.tsx';
import { AppShell, ViewId } from './components/AppShell.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CommunityReports } from './components/CommunityReports.tsx';
import { HomePage } from './components/HomePage.tsx';
import { PhishingScanner } from './components/PhishingScanner.tsx';
import { PublicReportPage } from './components/PublicReportPage.tsx';
import { ReportThreatForm } from './components/ReportThreatForm.tsx';
import { ReportTracking } from './components/ReportTracking.tsx';
import { ReviewerConsole } from './components/ReviewerConsole.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { BrandMark } from './components/ui/Primitives.tsx';

type PublicPage = 'home' | 'report' | 'auth';

export default function App() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register' | 'setup' | undefined>(undefined);
  const [pendingReportAfterAuth, setPendingReportAfterAuth] = useState(false);

  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [refreshTick, setRefreshTick] = useState(0);
  const [reportPrefill, setReportPrefill] = useState<{ url: string; message: string } | null>(null);
  const [bootError, setBootError] = useState('');

  const loadConfig = useCallback(async () => {
    try {
      const cfg = await apiRequest<PublicConfig>('/api/config/public');
      setConfig(cfg);
      setBootError('');
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to reach PhishDesk server.');
    }
  }, []);

  useEffect(() => {
    loadConfig();
    setOnUnauthorized(() => {
      setAuthToken(null);
      setUser(null);
      setPublicPage('home');
      setActiveView('dashboard');
    });
    return () => setOnUnauthorized(null);
  }, [loadConfig]);

  const handleAuthenticated = (token: string, authUser: AuthUser) => {
    setAuthToken(token);
    setUser(authUser);
    if (pendingReportAfterAuth) {
      setPendingReportAfterAuth(false);
      setActiveView('report');
    } else if (authUser.role === UserRole.ADMIN && config && config.campuses.length === 0) {
      setActiveView('admin');
    } else if (authUser.role === UserRole.REVIEWER) {
      setActiveView('reviewer');
    } else {
      setActiveView('dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // proceed to clear local state regardless
    }
    setAuthToken(null);
    setUser(null);
    setPublicPage('home');
    setActiveView('dashboard');
    setReportPrefill(null);
    setPendingReportAfterAuth(false);
    loadConfig();
  };

  const bumpRefresh = () => setRefreshTick((t) => t + 1);

  if (bootError) {
    return (
      <div className="min-h-screen bg-transparent flex flex-col items-center justify-center px-6 text-center">
        <BrandMark size="hero" />
        <p className="text-sm text-[#FECDD3] mt-6 max-w-md">{bootError}</p>
        <button
          type="button"
          onClick={() => loadConfig()}
          className="mt-5 px-4 py-2 rounded-lg bg-[#38BDF8] text-[#07111F] text-sm font-semibold hover:bg-[#7DD3FC] cursor-pointer"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="min-h-screen bg-transparent flex flex-col items-center justify-center gap-4">
        <BrandMark size="hero" />
        <div className="text-xs text-[#C4B5E8]">Loading campus configuration...</div>
      </div>
    );
  }

  if (!user) {
    if (publicPage === 'home') {
      return (
        <HomePage
          config={config}
          isAuthenticated={false}
          onGoReport={() => setPublicPage('report')}
          onGoAuth={(mode) => {
            setPendingReportAfterAuth(false);
            setAuthInitialMode(mode);
            setPublicPage('auth');
          }}
        />
      );
    }

    if (publicPage === 'report') {
      return (
        <PublicReportPage
          config={config}
          initialDraft={reportPrefill}
          onGoHome={() => setPublicPage('home')}
          onProceedToAuth={(draft) => {
            setReportPrefill(draft);
            setPendingReportAfterAuth(true);
            setAuthInitialMode(config.needsAdminSetup ? 'setup' : 'login');
            setPublicPage('auth');
          }}
        />
      );
    }

    return (
      <AuthScreen
        config={config}
        initialMode={authInitialMode}
        onBackHome={() => setPublicPage('home')}
        onAuthenticated={handleAuthenticated}
        onConfigRefresh={loadConfig}
      />
    );
  }

  const navigate = (view: string) => setActiveView(view as ViewId);

  return (
    <AppShell
      user={user}
      activeView={activeView}
      onNavigate={setActiveView}
      onLogout={handleLogout}
    >
      {activeView === 'home' && (
        <HomePage
          config={config}
          isAuthenticated
          onGoReport={() => setActiveView('report')}
          onGoAuth={() => setActiveView('dashboard')}
          onGoDashboard={() => setActiveView('dashboard')}
          onGoScanner={() => setActiveView('scanner')}
          onGoAlerts={() => setActiveView('alerts')}
        />
      )}

      {activeView === 'dashboard' && (
        <StudentDashboard
          user={user}
          onNavigate={navigate}
          refreshTick={refreshTick}
          hasCampusesConfigured={config.campuses.length > 0 && config.branches.length > 0}
        />
      )}

      {activeView === 'scanner' && (
        <PhishingScanner
          onSendToReport={(payload) => {
            setReportPrefill(payload);
            setActiveView('report');
          }}
        />
      )}

      {activeView === 'report' && (
        <ReportThreatForm
          user={user}
          config={config}
          prefill={reportPrefill}
          onClearPrefill={() => setReportPrefill(null)}
          onSubmitted={() => {
            bumpRefresh();
          }}
        />
      )}

      {activeView === 'tracking' && (
        <ReportTracking onNavigate={navigate} refreshTick={refreshTick} />
      )}

      {activeView === 'community' && (
        <CommunityReports onNavigate={navigate} refreshTick={refreshTick} />
      )}

      {activeView === 'alerts' && (
        <AlertBoard
          user={user}
          config={config}
          refreshTick={refreshTick}
          onChanged={bumpRefresh}
        />
      )}

      {activeView === 'reviewer' &&
        (user.role === UserRole.REVIEWER || user.role === UserRole.ADMIN) && (
          <ReviewerConsole
            config={config}
            refreshTick={refreshTick}
            onChanged={bumpRefresh}
          />
        )}

      {activeView === 'admin' && user.role === UserRole.ADMIN && (
        <AdminConsole currentUser={user} onConfigChanged={loadConfig} />
      )}
    </AppShell>
  );
}
