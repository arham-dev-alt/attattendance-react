import React, { useState } from 'react';
import { 
  createUserWithEmailAndPassword, 
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail
} from 'firebase/auth';
import { auth } from '../firebase';

export default function AuthModal({ isOpen, onClose, requireAuth = false, gateMessage = "" }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const clearState = () => {
    setError('');
    setSuccessMsg('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
  };

  const switchMode = (newMode) => {
    clearState();
    setMode(newMode);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      if (mode === 'signup') {
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setError("Password must be at least 6 characters.");
          setLoading(false);
          return;
        }
        await createUserWithEmailAndPassword(auth, email.trim(), password);
        onClose();

      } else if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onClose();

      } else if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setSuccessMsg("Password reset email sent! Check your inbox.");
      }
    } catch (err) {
      // Convert Firebase error codes to user-friendly messages
      const msg = {
        'auth/user-not-found': 'No account found with this email.',
        'auth/wrong-password': 'Incorrect password. Try again.',
        'auth/email-already-in-use': 'This email is already registered. Try logging in.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
        'auth/network-request-failed': 'Network error. Check your internet connection.',
        'auth/invalid-credential': 'Invalid email or password.',
      }[err.code] || err.message;
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      onClose();
    } catch (err) {
      const msg = {
        'auth/popup-closed-by-user': 'Google sign-in was closed before finishing.',
        'auth/popup-blocked': 'Popup was blocked. Allow popups and try again.',
        'auth/account-exists-with-different-credential': 'This email already uses another sign-in method.',
        'auth/network-request-failed': 'Network error. Check your internet connection.',
      }[err.code] || err.message;
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    // Backdrop overlay
    <div 
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
      onClick={(e) => { if (!requireAuth && e.target === e.currentTarget) onClose(); }}
    >
      {/* Modal card */}
      <div className="w-full max-w-md glass-card rounded-2xl overflow-hidden shadow-2xl border border-outline-variant/30 animate-fadeIn">
        
        {/* Header gradient banner */}
        <div className="bg-gradient-to-r from-ai-glow/20 to-primary/20 p-6 border-b border-outline-variant/20 relative overflow-hidden">
          <div className="absolute -right-8 -top-8 w-32 h-32 bg-ai-glow/10 rounded-full blur-2xl"></div>
          <div className="absolute -left-8 -bottom-8 w-32 h-32 bg-primary/10 rounded-full blur-2xl"></div>
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-ai-glow to-primary flex items-center justify-center shadow-lg shadow-purple-500/30">
                <span className="material-symbols-outlined text-white text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
              </div>
              <div>
                <h2 className="text-[20px] font-bold text-on-surface">My Attendance</h2>
                <p className="text-[10px] text-ai-glow font-bold uppercase tracking-wider">Student account</p>
              </div>
            </div>
            {!requireAuth && (
              <button
                onClick={onClose}
                className="material-symbols-outlined text-on-surface-variant hover:text-primary hover:bg-surface-bright/20 p-1 rounded-full transition-all"
              >
                close
              </button>
            )}
          </div>
        </div>

        {/* Mode tab toggle */}
        {mode !== 'reset' && (
          <div className="flex border-b border-outline-variant/20 bg-surface-container-lowest">
            <button
              onClick={() => switchMode('login')}
              className={`${requireAuth ? "w-full" : "flex-1"} py-3 text-[13px] font-bold transition-all duration-200 ${mode === 'login' ? 'text-primary border-b-2 border-primary bg-primary/5' : 'text-on-surface-variant hover:text-on-surface'}`}
            >
              Sign In
            </button>
            {!requireAuth && (
              <button
                onClick={() => switchMode('signup')}
                className={`flex-1 py-3 text-[13px] font-bold transition-all duration-200 ${mode === 'signup' ? 'text-primary border-b-2 border-primary bg-primary/5' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                Create Account
              </button>
            )}
          </div>
        )}

        {/* Form area */}
        <div className="p-6 space-y-4">

          {mode === 'reset' && (
            <div>
              <button
                onClick={() => switchMode('login')}
                className="flex items-center gap-1 text-[11px] text-on-surface-variant hover:text-primary mb-4 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                Back to Sign In
              </button>
              <h3 className="text-[16px] font-bold text-on-surface">Reset Your Password</h3>
              <p className="text-[11px] text-on-surface-variant mt-1">Enter your email and we'll send you a reset link.</p>
            </div>
          )}

          {gateMessage && (
            <div className="flex items-start gap-2 bg-status-warning/10 border border-status-warning/30 rounded-lg p-3">
              <span className="material-symbols-outlined text-status-warning text-[16px] mt-0.5">info</span>
              <p className="text-[12px] text-status-warning">{gateMessage}</p>
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-2 bg-status-critical/10 border border-status-critical/30 rounded-lg p-3">
              <span className="material-symbols-outlined text-status-critical text-[16px] mt-0.5">error</span>
              <p className="text-[12px] text-status-critical">{error}</p>
            </div>
          )}

          {/* Success banner */}
          {successMsg && (
            <div className="flex items-start gap-2 bg-status-safe/10 border border-status-safe/30 rounded-lg p-3">
              <span className="material-symbols-outlined text-status-safe text-[16px] mt-0.5">check_circle</span>
              <p className="text-[12px] text-status-safe">{successMsg}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Email input */}
            <div>
              <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Email Address</label>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">mail</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg pl-10 pr-4 py-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                />
              </div>
            </div>

            {/* Password input (not shown in reset mode) */}
            {mode !== 'reset' && (
              <div>
                <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Password</label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">lock</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg pl-10 pr-10 py-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] hover:text-primary transition-colors"
                  >
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </button>
                </div>
              </div>
            )}

            {/* Confirm Password (sign up only) */}
            {mode === 'signup' && (
              <div>
                <label className="text-[11px] font-bold text-on-surface-variant uppercase mb-1 block">Confirm Password</label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">lock_reset</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    required
                    className="w-full bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-lg pl-10 pr-4 py-2.5 text-[13px] focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                  />
                </div>
              </div>
            )}

            {/* Forgot password link (login mode only) */}
            {mode === 'login' && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-[11px] text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-ai-glow to-primary text-white font-bold text-[14px] rounded-xl hover:brightness-110 active:scale-95 duration-200 transition-all shadow-lg shadow-purple-500/20 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">sync</span>
                  Processing...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                    {mode === 'signup' ? 'person_add' : mode === 'reset' ? 'send' : 'login'}
                  </span>
                  {mode === 'signup' ? 'Create Account' : mode === 'reset' ? 'Send Reset Link' : 'Sign In'}
                </>
              )}
            </button>

          </form>

          {/* Divider */}
          {!requireAuth && (
            <>
              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 h-px bg-outline-variant/30"></div>
                <span className="text-[10px] text-on-surface-variant font-medium">OR</span>
                <div className="flex-1 h-px bg-outline-variant/30"></div>
              </div>

              <button
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 bg-surface-container border border-outline-variant/30 text-on-surface font-bold text-[13px] rounded-xl hover:bg-surface-bright/15 active:scale-95 duration-200 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">account_circle</span>
                Continue with Google
              </button>
            </>
          )}

          <p className="text-center text-[10px] text-on-surface-variant leading-relaxed">
            Sign in with the account provided by your admin to access the portal.
          </p>
        </div>
      </div>
    </div>
  );
}
