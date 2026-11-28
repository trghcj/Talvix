import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useRedirectAfterAuth } from '../utils/redirect';
import { AuthDivider, AuthError, AuthShell, GoogleButton } from '../components/auth/AuthShell';
import { Spinner } from '../components/ui/kit';
import { buttonStyles, fieldStyles } from '../components/ui/styles';

const MIN_PASSWORD = 8;

export const Register = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState('');

  const { register, loginWithGoogle, error, clearError } = useAuthStore();
  const navigate = useNavigate();
  const redirectTo = useRedirectAfterAuth();
  const location = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');
    clearError();

    if (password.length < MIN_PASSWORD) return setValidationError(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (password !== confirmPassword) return setValidationError('Passwords do not match.');

    setIsLoading(true);
    try {
      await register(email, password, fullName.trim());
      navigate(redirectTo, { replace: true });
    } catch {
      // The store shows the error
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    try {
      await loginWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch {
      // The store shows the error
    }
  };

  const shownError = validationError || error;
  const strength = Math.min(4, [password.length >= MIN_PASSWORD, /[A-Z]/.test(password), /[0-9]/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length);
  const strengthLabel = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][password.length < MIN_PASSWORD ? 0 : strength];
  const strengthColor = ['bg-rose-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-500'][password.length < MIN_PASSWORD ? 0 : strength];

  return (
    <AuthShell
      title="Create your account"
      subtitle="Apply to jobs as a candidate, or set up your company to start hiring."
      footer={<>Already have an account? <Link to="/login" state={location.state} className="font-semibold">Sign in</Link></>}
    >
      {shownError && <AuthError message={shownError} onClose={() => { setValidationError(''); clearError(); }} />}

      <GoogleButton onClick={handleGoogleSignUp} label="Sign up with Google" />
      <AuthDivider />

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className={fieldStyles.label}>Full name</span>
          <input type="text" autoComplete="name" required maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Alex Sharma" className={`${fieldStyles.input} py-3`} />
        </label>
        <label className="block">
          <span className={fieldStyles.label}>Email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className={`${fieldStyles.input} py-3`} />
        </label>
        <label className="block">
          <span className={fieldStyles.label}>Password</span>
          <span className="relative block">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`At least ${MIN_PASSWORD} characters`}
              className={`${fieldStyles.input} py-3 pr-11`}
            />
            <button type="button" onClick={() => setShowPassword((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-primary)" aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </span>
          {password && (
            <span className="mt-2 flex items-center gap-3">
              <span className="flex-1 grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={`h-1.5 rounded-full ${i < Math.max(1, password.length < MIN_PASSWORD ? 1 : strength) ? strengthColor : 'bg-(--bg-secondary)'}`} />
                ))}
              </span>
              <span className="text-xs font-medium text-(--text-muted) w-16 text-right">{strengthLabel}</span>
            </span>
          )}
        </label>
        <label className="block">
          <span className={fieldStyles.label}>Confirm password</span>
          <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repeat your password" className={`${fieldStyles.input} py-3`} />
        </label>

        <button type="submit" disabled={isLoading} className={`${buttonStyles.primary} w-full py-3 mt-2`}>
          {isLoading ? <Spinner size={18} /> : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
};
