import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useRedirectAfterAuth } from '../utils/redirect';
import { AuthDivider, AuthError, AuthShell, GoogleButton } from '../components/auth/AuthShell';
import { Spinner } from '../components/ui/kit';
import { buttonStyles, fieldStyles } from '../components/ui/styles';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const { login, loginWithGoogle, resetPassword, error, clearError } = useAuthStore();
  const navigate = useNavigate();
  const redirectTo = useRedirectAfterAuth();
  const location = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    clearError();
    try {
      if (resetMode) {
        await resetPassword(email.trim());
        toast.success('If an account exists for that email, a reset link is on its way.');
        setResetMode(false);
      } else {
        await login(email, password);
        navigate(redirectTo, { replace: true });
      }
    } catch {
      // The store shows the error
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      await loginWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch {
      // The store shows the error
    }
  };

  return (
    <AuthShell
      title={resetMode ? 'Reset your password' : 'Welcome back'}
      subtitle={resetMode ? "Enter your email and we'll send you a link to choose a new password." : 'Sign in to continue to Talvix.'}
      footer={<>Don't have an account? <Link to="/register" state={location.state} className="font-semibold">Create one</Link></>}
    >
      {error && <AuthError message={error} onClose={clearError} />}

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className={fieldStyles.label}>Email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className={`${fieldStyles.input} py-3`} />
        </label>

        {!resetMode && (
          <label className="block">
            <span className="flex items-center justify-between">
              <span className={fieldStyles.label}>Password</span>
              <button type="button" onClick={() => { setResetMode(true); clearError(); }} className="text-sm font-medium text-(--accent-primary) mb-1.5">
                Forgot password?
              </button>
            </span>
            <span className="relative block">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                className={`${fieldStyles.input} py-3 pr-11`}
              />
              <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-primary)" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </span>
          </label>
        )}

        <button type="submit" disabled={isLoading} className={`${buttonStyles.primary} w-full py-3`}>
          {isLoading ? <Spinner size={18} /> : resetMode ? 'Send reset link' : 'Sign in'}
        </button>
        {resetMode && (
          <button type="button" onClick={() => { setResetMode(false); clearError(); }} className={`${buttonStyles.ghost} w-full`}>
            Back to sign in
          </button>
        )}
      </form>

      {!resetMode && (
        <>
          <AuthDivider />
          <GoogleButton onClick={handleGoogleSignIn} label="Continue with Google" />
        </>
      )}
    </AuthShell>
  );
};
