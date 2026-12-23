import {
  ArrowRight,
  Laptop,
  Moon,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface SignInScreenProps {
  pendingRoomHint?: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function SignInScreen({
  pendingRoomHint,
  darkMode,
  onToggleDarkMode,
}: SignInScreenProps) {
  const { signInWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 lg:px-10 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          Relay
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          <span className="whitespace-nowrap shrink-0">Cross-Device Sync</span>
          <span className="whitespace-nowrap shrink-0">QR Handoff</span>
          <span className="whitespace-nowrap shrink-0">Room Codes</span>
          <span className="whitespace-nowrap shrink-0">Live Presence</span>
        </nav>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                Real-time rooms · Instant device handoff
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] text-balance">
                One conversation across every device you carry.
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
                Start a room on your laptop, scan the QR code or enter the 6-character code on your
                phone, and chat in real time with synced message history and live device presence.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-medium text-sm">
                  <Laptop className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Multi-device</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every browser tab and phone session appears with its own device label.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-medium text-sm">
                  <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>QR &amp; code join</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Move a room from desktop to mobile in seconds without retyping URLs.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-medium text-sm">
                  <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Live typing</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Messages, edits, replies, and typing states stream instantaneously.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {pendingRoomHint ? 'Sign in to join room' : 'Sign in to Relay'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {pendingRoomHint
                    ? `You opened an invite for "${pendingRoomHint}". Sign in with Google to enter the conversation.`
                    : 'Use the same Google account across devices for automatic room sync, or invite anyone with a room code.'}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                >
                  {authError}
                </div>
              )}

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>{signingIn ? 'Connecting...' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-start gap-2.5 pt-2 text-xs text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Messages are stored in Firestore and scoped strictly to room members.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
