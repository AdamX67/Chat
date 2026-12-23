import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { ChatWorkspace } from './components/ChatWorkspace';

const THEME_STORAGE_KEY = 'relay_theme';

function getInitialInvite(): { roomId: string | null; joinCode: string | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get('room');
    const joinCode = params.get('code');
    return {
      roomId: roomId ? roomId.trim() : null,
      joinCode: joinCode ? joinCode.trim().toUpperCase() : null,
    };
  } catch {
    return { roomId: null, joinCode: null };
  }
}

function AppContent() {
  const { user, authReady } = useAuth();
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [pendingInvite, setPendingInvite] = useState(getInitialInvite);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const handleClearPendingInvite = useCallback(() => {
    setPendingInvite({ roomId: null, joinCode: null });
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      url.searchParams.delete('code');
      window.history.replaceState({}, '', url.pathname + url.search);
    } catch {
      // ignore
    }
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <div className="w-4 h-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <span>Loading Relay...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <SignInScreen
        pendingRoomHint={pendingInvite.joinCode || pendingInvite.roomId}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  return (
    <ChatWorkspace
      pendingRoomId={pendingInvite.roomId}
      pendingJoinCode={pendingInvite.joinCode}
      onClearPendingInvite={handleClearPendingInvite}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((d) => !d)}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
