import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Mail, UserPlus } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError } from '../../services/apiClient';
import { authService } from '../../services/authService';
import { COUNTRY_CODES, LANGUAGES, getDashboardRouteForRole } from '../../utils/constants';

const emailFormSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

const otpSchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Enter the 6-digit verification code'),
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  countryCode: z.string().regex(/^\+[1-9][0-9]{0,3}$/).default('+91'),
  phoneNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{6,15}$/, 'Enter a valid 6 to 15 digit phone number')
    .optional()
    .or(z.literal('')),
  preferredLanguage: z.string().min(2),
  locationText: z.string().trim().min(2, 'City, district, or area is required').max(200),
  termsAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the Terms and Privacy Policy' }),
  }),
});

type EmailValues = z.infer<typeof emailFormSchema>;
type OtpValues = z.infer<typeof otpSchema>;
type ProfileValues = z.infer<typeof profileSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user, establishSession } = useAuth();

  const [step, setStep] = useState<'email' | 'otp' | 'profile'>('email');
  const [targetEmail, setTargetEmail] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devNotice, setDevNotice] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(getDashboardRouteForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const emailForm = useForm<EmailValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: '' },
  });

  const otpForm = useForm<OtpValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  });

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      countryCode: '+91',
      phoneNumber: '',
      preferredLanguage: 'en',
      locationText: '',
      termsAccepted: undefined as unknown as true,
    },
  });

  const handleSendOtp = async (values: EmailValues) => {
    setErrorMessage(null);
    setDevNotice(null);
    setPreviewUrl(null);
    setBusy(true);
    try {
      const res = await authService.sendOtp({
        email: values.email,
        purpose: 'register',
      });
      setTargetEmail(res.email);
      setCountdown(res.resendAvailableInSeconds);
      if (res.devNotice) setDevNotice(res.devNotice);
      if (res.previewUrl) setPreviewUrl(res.previewUrl);
      setStep('otp');
      otpForm.reset();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Unable to send OTP. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (values: OtpValues) => {
    setErrorMessage(null);
    setBusy(true);
    try {
      const verified = await authService.verifyRegistrationOtp({
        email: targetEmail,
        otp: values.otp,
      });
      setRegistrationToken(verified.registrationToken);
      setDevNotice(null);
      setPreviewUrl(null);
      setStep('profile');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Invalid or expired OTP code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAccount = async (values: ProfileValues) => {
    setErrorMessage(null);
    setBusy(true);
    const matchedCountry =
      COUNTRY_CODES.find((c) => c.code === values.countryCode)?.country ?? 'IN';
    try {
      const session = await authService.register({
        email: targetEmail,
        registrationToken,
        fullName: values.fullName,
        countryCode: values.countryCode,
        phoneNumber: values.phoneNumber || '',
        preferredLanguage: values.preferredLanguage,
        locationText: values.locationText,
        country: matchedCountry,
        termsAccepted: true,
      });
      await establishSession(session.accessToken, session.user);
      navigate(session.redirectPath, { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Registration failed. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create your Seva Sangam account"
      subtitle="Verify your email address to request assistance, track relief updates, and connect with verified NGOs."
    >
      <div className="mb-5 flex items-center justify-between text-xs font-medium text-slate-500">
        <span className={step === 'email' ? 'font-bold text-[#0F766E]' : 'text-[#16A34A]'}>
          1. Email
        </span>
        <span className="mx-2 h-px flex-1 bg-slate-200" />
        <span
          className={
            step === 'otp'
              ? 'font-bold text-[#0F766E]'
              : step === 'profile'
                ? 'text-[#16A34A]'
                : ''
          }
        >
          2. Verify OTP
        </span>
        <span className="mx-2 h-px flex-1 bg-slate-200" />
        <span className={step === 'profile' ? 'font-bold text-[#0F766E]' : ''}>
          3. Profile
        </span>
      </div>

      {errorMessage && (
        <Alert variant="error" className="mb-4">
          {errorMessage}
        </Alert>
      )}

      {devNotice && (
        <Alert variant="warning" title="Development Testing Mode" className="mb-4">
          {devNotice}
        </Alert>
      )}

      {previewUrl && (
        <Alert variant="info" title="Test Email Inbox Preview" className="mb-4">
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            Open Ethereal Email OTP Preview
          </a>
        </Alert>
      )}

      {step === 'email' && (
        <form
          onSubmit={emailForm.handleSubmit(handleSendOtp)}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Email Address"
            type="email"
            placeholder="you@example.org"
            error={emailForm.formState.errors.email?.message}
            {...emailForm.register('email')}
          />

          <Button type="submit" className="w-full" size="lg" loading={busy}>
            <Mail className="h-4 w-4" />
            Send Verification OTP
          </Button>
        </form>
      )}

      {step === 'otp' && (
        <form
          onSubmit={otpForm.handleSubmit(handleVerifyOtp)}
          className="space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Verifying</p>
              <p className="truncate font-semibold text-slate-900">{targetEmail}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setErrorMessage(null);
              }}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Change
            </button>
          </div>

          <Input
            label="6-Digit OTP"
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            error={otpForm.formState.errors.otp?.message}
            {...otpForm.register('otp')}
          />

          <Button type="submit" className="w-full" size="lg" loading={busy}>
            <CheckCircle2 className="h-4 w-4" />
            Verify Email Address
          </Button>

          <div className="text-right text-xs">
            <button
              type="button"
              disabled={countdown > 0 || busy}
              onClick={() => handleSendOtp({ email: targetEmail })}
              className="font-semibold text-[#0F766E] disabled:text-slate-400"
            >
              {countdown > 0 ? `Resend OTP in ${countdown}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      {step === 'profile' && (
        <form
          onSubmit={profileForm.handleSubmit(handleCreateAccount)}
          className="space-y-4"
          noValidate
        >
          <Alert variant="success">Email verified: {targetEmail}</Alert>

          <Input
            label="Full Name"
            placeholder="Enter your full name"
            error={profileForm.formState.errors.fullName?.message}
            {...profileForm.register('fullName')}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Country Code"
              options={COUNTRY_CODES.map((c) => ({ value: c.code, label: c.label }))}
              error={profileForm.formState.errors.countryCode?.message}
              {...profileForm.register('countryCode')}
            />
            <Input
              label="Phone Number (Optional)"
              type="tel"
              inputMode="numeric"
              placeholder="9876543210"
              error={profileForm.formState.errors.phoneNumber?.message}
              {...profileForm.register('phoneNumber')}
            />
          </div>

          <Select
            label="Preferred Language"
            options={LANGUAGES}
            error={profileForm.formState.errors.preferredLanguage?.message}
            {...profileForm.register('preferredLanguage')}
          />

          <Input
            label="Location (City / District / State)"
            placeholder="e.g., Guwahati, Assam"
            error={profileForm.formState.errors.locationText?.message}
            {...profileForm.register('locationText')}
          />

          <div className="space-y-1">
            <label className="flex items-start gap-2.5 text-xs text-slate-600">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                {...profileForm.register('termsAccepted')}
              />
              <span>
                I accept the{' '}
                <Link to="/terms" className="font-semibold text-[#0F766E] hover:underline">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="font-semibold text-[#0F766E] hover:underline">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            {profileForm.formState.errors.termsAccepted && (
              <p className="text-xs font-medium text-[#DC2626]">
                {profileForm.formState.errors.termsAccepted.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" size="lg" loading={busy}>
            <UserPlus className="h-4 w-4" />
            Complete Registration
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#0F766E] hover:underline">
          Sign in here
        </Link>
      </div>
    </AuthLayout>
  );
}
