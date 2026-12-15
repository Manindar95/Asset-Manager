import { Loader2, LogIn } from 'lucide-react';

interface AuthGateProps {
  signingIn: boolean;
  authError: string | null;
  onSignIn: () => void;
}

export function AuthGate({ signingIn, authError, onSignIn }: AuthGateProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 font-display">
          ArthaLedger
        </h1>

        <button
          type="button"
          onClick={onSignIn}
          disabled={signingIn}
          className="mt-6 w-full px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          {signingIn ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          Sign in with Google
        </button>

        {authError && (
          <p className="mt-4 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-left">
            {authError}
          </p>
        )}
      </div>
    </div>
  );
}
