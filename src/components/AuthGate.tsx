import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  LogIn,
  User,
} from 'lucide-react';
import alpineBg from '../assets/images/login_bg_alpine_1797435703162.jpg';
import oceanBg from '../assets/images/login_bg_ocean_1797435703317.jpg';
import desertBg from '../assets/images/login_bg_desert_1797435703971.jpg';
import forestBg from '../assets/images/login_bg_forest_1797435701954.jpg';

export type AuthView = 'login' | 'create';

const PROFILE_IMAGE_URL = (import.meta.env.VITE_PROFILE_IMAGE_URL ?? '').trim();

const SPOTLIGHT_SCENES = [
  { id: 'alpine', src: alpineBg, label: 'Alpine Dawn' },
  { id: 'ocean', src: oceanBg, label: 'Coastal Twilight' },
  { id: 'desert', src: desertBg, label: 'Dusk Dunes' },
  { id: 'forest', src: forestBg, label: 'Cedar Mist' },
] as const;

interface AuthGateProps {
  authStatusLoading: boolean;
  passwordConfigured: boolean;
  passwordMode?: 'env' | 'claimed' | 'setup';
  emailConfigured?: boolean;
  hasRecoveryEmail?: boolean;
  maskedEmail?: string | null;
  resetToken: string | null;
  resetValidationError: string | null;
  sessionToken: string | null;
  hasFirebaseUser: boolean;
  firebaseConfigured?: boolean;
  signingIn: boolean;
  authError: string | null;
  onSetupPassword: (password: string, email?: string) => Promise<void>;
  onConfirmResetPassword: (token: string, password: string) => Promise<void>;
  onLoginPassword: (password: string) => Promise<void>;
  onRequestPasswordReset?: () => Promise<{ maskedEmail: string }>;
  onClearResetToken: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailPasswordSignIn: (
    email: string,
    password: string,
    createAccount: boolean
  ) => Promise<void>;
}

export function AuthGate({
  authStatusLoading,
  passwordConfigured,
  resetToken,
  resetValidationError,
  sessionToken,
  hasFirebaseUser,
  firebaseConfigured = true,
  signingIn,
  authError,
  onSetupPassword,
  onConfirmResetPassword,
  onLoginPassword,
  onClearResetToken,
  onGoogleSignIn,
  onEmailPasswordSignIn,
}: AuthGateProps) {
  const [view, setView] = useState<AuthView>('login');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Interactive Windows Spotlight background & lock-preview state
  const [bgIndex, setBgIndex] = useState(0);
  const [backdropOnly, setBackdropOnly] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });

  // Optional Email/Password Firebase sync fallback when Google Sign-In isn't used
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [fbPassword, setFbPassword] = useState('');
  const [createAccount, setCreateAccount] = useState(false);

  // Rotate scenic background images smoothly
  useEffect(() => {
    const timer = window.setInterval(() => {
      setBgIndex((prev) => (prev + 1) % SPOTLIGHT_SCENES.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, []);

  // Update lock-screen clock every 15s
  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => window.clearInterval(clockTimer);
  }, []);

  // Choose initial view once status checks finish
  useEffect(() => {
    if (authStatusLoading) return;
    if (resetToken || !passwordConfigured) {
      setView('create');
    } else {
      setView('login');
    }
  }, [authStatusLoading, passwordConfigured, resetToken]);

  const switchView = (next: AuthView) => {
    setLocalError(null);
    setPassword('');
    setConfirmPassword('');
    if (next !== 'create' && resetToken) {
      onClearResetToken();
    }
    setView(next);
  };

  const cycleWallpaper = (delta: number) => {
    setBgIndex((prev) => (prev + delta + SPOTLIGHT_SCENES.length) % SPOTLIGHT_SCENES.length);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerOffset({ x: nx * 14, y: ny * 10 });
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!password) {
      setLocalError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await onLoginPassword(password);
      setPassword('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Incorrect password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      if (resetToken) {
        await onConfirmResetPassword(resetToken, password);
      } else {
        await onSetupPassword(password, recoveryEmail.trim() || undefined);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to save password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!email.trim() || !fbPassword) {
      setLocalError('Enter email and password.');
      return;
    }
    await onEmailPasswordSignIn(email.trim(), fbPassword, createAccount);
  };

  const displayError = localError || resetValidationError || authError;
  const activeScene = SPOTLIGHT_SCENES[bgIndex];

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateString = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div
      onMouseMove={handleMouseMove}
      onClick={() => {
        if (backdropOnly) setBackdropOnly(false);
      }}
      className="relative min-h-screen w-full overflow-hidden bg-slate-950 flex flex-col justify-between"
    >
      {/* Crossfading Spotlight Wallpaper Layer with Subtle Interactive Parallax */}
      <div
        className="absolute inset-0 pointer-events-none transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${-pointerOffset.x}px, ${-pointerOffset.y}px, 0) scale(1.04)`,
        }}
        aria-hidden="true"
      >
        {SPOTLIGHT_SCENES.map((scene, idx) => (
          <img
            key={scene.id}
            src={scene.src}
            alt=""
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-out ${
              idx === bgIndex ? 'opacity-100' : 'opacity-0'
            } ${backdropOnly ? 'blur-none brightness-100' : 'blur-[6px] brightness-[0.82]'}`}
          />
        ))}
        {/* Measured Contrast Scrim */}
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            backdropOnly
              ? 'bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-slate-950/30'
              : 'bg-gradient-to-b from-slate-950/45 via-slate-950/55 to-slate-950/75'
          }`}
        />
      </div>

      {/* Top Brand Bar */}
      <header className="relative z-10 flex items-center justify-between px-6 sm:px-8 pt-6">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-display drop-shadow-md whitespace-nowrap">
          Nidhi Kanakku
        </h1>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setBackdropOnly((prev) => !prev);
          }}
          className="px-3 py-1.5 text-xs font-medium text-white/90 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          {backdropOnly ? 'Show Sign In' : 'View Backdrop'}
        </button>
      </header>

      {/* Center Stage: Windows Lock Clock OR Circular Avatar + Sign-In */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-8">
        {backdropOnly ? (
          <div className="text-center text-white space-y-2 transition-opacity duration-300">
            <div className="text-6xl sm:text-7xl font-semibold tracking-tight font-display tabular-nums drop-shadow-md">
              {timeString}
            </div>
            <div className="text-base sm:text-lg font-medium text-white/90 drop-shadow-sm">
              {dateString}
            </div>
            <p className="pt-4 text-xs text-white/75">
              Click anywhere to sign in
            </p>
          </div>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] flex flex-col items-center text-center"
          >
            {/* Circular Profile Thumbnail Directly Above Password */}
            <div className="w-28 h-28 rounded-full overflow-hidden ring-2 ring-white/45 bg-slate-800/80 shadow-2xl flex items-center justify-center shrink-0">
              {PROFILE_IMAGE_URL && !avatarFailed ? (
                <img
                  src={PROFILE_IMAGE_URL}
                  alt="Account profile"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-12 h-12 text-white/80" />
              )}
            </div>

            {authStatusLoading ? (
              <div className="mt-6 flex items-center justify-center gap-2 text-xs text-white/85">
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking session...
              </div>
            ) : !sessionToken ? (
              <>
                {view === 'login' && (
                  <form onSubmit={handleLoginSubmit} className="mt-6 w-full space-y-3">
                    <div className="relative flex items-center">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoFocus
                        autoComplete="current-password"
                        aria-label="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full h-12 pl-4 pr-22 text-sm text-white placeholder:text-white/60 bg-slate-900/55 hover:bg-slate-900/65 focus:bg-slate-900/75 backdrop-blur-xl border border-white/25 focus:border-white/70 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white/75 transition-colors shadow-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-12 p-2 text-white/70 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 transition-colors"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        aria-label="Sign in"
                        className="absolute right-1.5 w-9 h-9 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ArrowRight className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {displayError && (
                      <p className="text-xs font-medium text-red-100 bg-red-950/70 backdrop-blur-md border border-red-400/40 rounded-lg px-3 py-2">
                        {displayError}
                      </p>
                    )}

                    {!passwordConfigured && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => switchView('create')}
                          className="text-xs font-medium text-white/85 hover:text-white underline underline-offset-2"
                        >
                          Create Password
                        </button>
                      </div>
                    )}
                  </form>
                )}

                {view === 'create' && (
                  <form onSubmit={handleCreateSubmit} className="mt-6 w-full space-y-3 text-left">
                    <div className="text-xs font-medium text-white/85 text-center">
                      {resetToken ? 'Create New Password' : 'Create Password'}
                    </div>

                    {!resetToken && !passwordConfigured && (
                      <input
                        id="setup-email"
                        type="email"
                        autoComplete="email"
                        aria-label="Email (optional)"
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        placeholder="Email (optional)"
                        className="w-full h-11 px-4 text-sm text-white placeholder:text-white/60 bg-slate-900/55 backdrop-blur-xl border border-white/25 focus:border-white/70 rounded-lg focus:outline-none transition-colors"
                      />
                    )}

                    <div className="relative flex items-center">
                      <input
                        id="create-password"
                        type={showPassword ? 'text' : 'password'}
                        autoFocus
                        autoComplete="new-password"
                        aria-label="New Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="New Password"
                        className="w-full h-11 pl-4 pr-10 text-sm text-white placeholder:text-white/60 bg-slate-900/55 backdrop-blur-xl border border-white/25 focus:border-white/70 rounded-lg focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 p-1.5 text-white/70 hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <input
                      id="create-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      aria-label="Confirm Password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm Password"
                      className="w-full h-11 px-4 text-sm text-white placeholder:text-white/60 bg-slate-900/55 backdrop-blur-xl border border-white/25 focus:border-white/70 rounded-lg focus:outline-none transition-colors"
                    />

                    {displayError && (
                      <p className="text-xs font-medium text-red-100 bg-red-950/70 backdrop-blur-md border border-red-400/40 rounded-lg px-3 py-2 text-center">
                        {displayError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full h-11 px-4 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-lg"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      {resetToken ? 'Update Password' : 'Create Password'}
                    </button>

                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={() => switchView('login')}
                        className="text-xs font-medium text-white/85 hover:text-white underline underline-offset-2"
                      >
                        Back to Login
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : !firebaseConfigured ? (
              <div className="mt-6 w-full p-4 bg-slate-900/70 backdrop-blur-xl border border-white/20 rounded-xl text-xs text-white/90 space-y-2">
                <p className="font-semibold text-white">Firebase Not Configured</p>
                <p className="text-white/75 leading-relaxed">
                  Add your Firebase credentials to <code className="text-emerald-300">.env</code> (or{' '}
                  <code className="text-emerald-300">firebase-applet-config.json</code>) to enable cloud sync and sign-in.
                </p>
              </div>
            ) : !hasFirebaseUser ? (
              <div className="mt-6 w-full space-y-3">
                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  disabled={signingIn}
                  className="w-full h-11 px-4 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-lg"
                >
                  {signingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  Sign in with Google
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setShowEmailLogin((prev) => !prev);
                    }}
                    className="text-xs text-white/80 hover:text-white underline underline-offset-2"
                  >
                    {showEmailLogin ? 'Hide Email Login' : 'Use Email & Password'}
                  </button>
                </div>

                {showEmailLogin && (
                  <form
                    onSubmit={handleEmailSubmit}
                    className="p-4 bg-slate-900/65 backdrop-blur-xl border border-white/20 rounded-xl space-y-3 text-left"
                  >
                    <input
                      id="fb-email"
                      type="email"
                      autoComplete="email"
                      aria-label="Email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full h-10 px-3 text-sm text-white placeholder:text-white/55 bg-white/10 border border-white/20 rounded-lg focus:outline-none focus:border-white/60"
                    />
                    <input
                      id="fb-pass"
                      type="password"
                      autoComplete={createAccount ? 'new-password' : 'current-password'}
                      aria-label="Account Password"
                      value={fbPassword}
                      onChange={(e) => setFbPassword(e.target.value)}
                      placeholder="Account Password"
                      className="w-full h-10 px-3 text-sm text-white placeholder:text-white/55 bg-white/10 border border-white/20 rounded-lg focus:outline-none focus:border-white/60"
                    />
                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => setCreateAccount((prev) => !prev)}
                        className="text-emerald-300 hover:text-emerald-200 font-medium"
                      >
                        {createAccount ? 'Existing account?' : 'Create account'}
                      </button>
                      <button
                        type="submit"
                        disabled={signingIn}
                        className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 rounded-lg transition-colors"
                      >
                        {createAccount ? 'Register' : 'Continue'}
                      </button>
                    </div>
                  </form>
                )}

                {displayError && (
                  <p className="text-xs font-medium text-red-100 bg-red-950/70 backdrop-blur-md border border-red-400/40 rounded-lg px-3 py-2">
                    {displayError}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        )}
      </main>

      {/* Bottom Bar: Windows-Style Clock & Interactive Spotlight Scene Switcher */}
      <footer className="relative z-10 flex items-end justify-between gap-4 px-6 sm:px-8 pb-6">
        <div className="text-white/85">
          {!backdropOnly && (
            <>
              <div className="text-xl font-semibold font-display tabular-nums leading-tight">
                {timeString}
              </div>
              <div className="text-xs text-white/75">{dateString}</div>
            </>
          )}
        </div>

        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1 px-2 py-1 bg-slate-900/50 backdrop-blur-md border border-white/15 rounded-lg text-white/90"
        >
          <button
            type="button"
            onClick={() => cycleWallpaper(-1)}
            aria-label="Previous background"
            className="p-2 text-white/75 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-medium px-1.5 whitespace-nowrap">
            {activeScene.label}
          </span>
          <button
            type="button"
            onClick={() => cycleWallpaper(1)}
            aria-label="Next background"
            className="p-2 text-white/75 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
