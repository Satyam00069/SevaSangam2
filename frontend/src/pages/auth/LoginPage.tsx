import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { ApiError } from '../../services/apiClient';
import { authService } from '../../services/authService';
import { getDashboardRouteForRole } from '../../utils/constants';

const emailFormSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

const otpSchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Enter the 6-digit verification code'),
});

type EmailFormValues = z.infer<typeof emailFormSchema>;
type OtpFormValues = z.infer<typeof otpSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user, establishSession } = useAuth();

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [targetEmail, setTargetEmail] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devNotice, setDevNotice] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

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

  const emailForm = useForm<EmailFormValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: {
      email: '',
    },
  });

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: {
      otp: '',
    },
  });

  const handleSendOtp = async (values: EmailFormValues) => {
    setErrorMessage(null);
    setDevNotice(null);
    setPreviewUrl(null);
    setSendingOtp(true);
    try {
      const res = await authService.sendOtp({
        email: values.email,
        purpose: 'login',
      });
      setTargetEmail(res.email);
      setCountdown(res.resendAvailableInSeconds);
      if (res.devNotice) setDevNotice(res.devNotice);
      if (res.previewUrl) setPreviewUrl(res.previewUrl);
      setStep('otp');
      otpForm.reset();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Unable to send OTP right now. Please try again.'
      );
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    await handleSendOtp({ email: targetEmail });
  };

  const handleVerifyOtp = async (values: OtpFormValues) => {
    setErrorMessage(null);
    setVerifyingOtp(true);
    try {
      const session = await authService.verifyOtpLogin({
        email: targetEmail,
        otp: values.otp,
      });
      await establishSession(session.accessToken, session.user);
      navigate(session.redirectPath, { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'OTP verification failed. Please check the code and retry.'
      );
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('email');
    setErrorMessage(null);
    setDevNotice(null);
    setPreviewUrl(null);
    setCountdown(0);
    otpForm.reset();
  };

  return (
    <AuthLayout
      title="Sign in to Seva Sangam"
      subtitle="Enter your registered email address to receive a one-time 6-digit verification code."
    >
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

      {step === 'email' ? (
        <form
          onSubmit={emailForm.handleSubmit(handleSendOtp)}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Email Address"
            type="email"
            placeholder="you@example.org"
            autoComplete="email"
            error={emailForm.formState.errors.email?.message}
            {...emailForm.register('email')}
          />

          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={sendingOtp}
          >
            <Mail className="h-4 w-4" />
            Send OTP
          </Button>
        </form>
      ) : (
        <form
          onSubmit={otpForm.handleSubmit(handleVerifyOtp)}
          className="space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">OTP sent to</p>
              <p className="truncate font-semibold text-slate-900">{targetEmail}</p>
            </div>
            <button
              type="button"
              onClick={handleChangeEmail}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Change email
            </button>
          </div>

          <Input
            label="6-Digit Verification Code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            autoComplete="one-time-code"
            error={otpForm.formState.errors.otp?.message}
            {...otpForm.register('otp')}
          />

          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={verifyingOtp}
          >
            <KeyRound className="h-4 w-4" />
            Verify & Sign In
          </Button>

          <div className="flex items-center justify-between pt-1 text-xs text-slate-600">
            <span>Didn&apos;t receive the email?</span>
            <button
              type="button"
              disabled={countdown > 0 || sendingOtp}
              onClick={handleResendOtp}
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] disabled:cursor-not-allowed disabled:text-slate-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {countdown > 0 ? `Resend OTP in ${countdown}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        New to Seva Sangam?{' '}
        <Link to="/register" className="font-semibold text-[#0F766E] hover:underline">
          Create a citizen account
        </Link>
      </div>

      <p className="mt-4 text-center text-xs text-slate-500">
        By signing in, you agree to our{' '}
        <Link to="/terms" className="text-[#0F766E] hover:underline">
          Terms of Service
        </Link>{' '}
        and{' '}
        <Link to="/privacy" className="text-[#0F766E] hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </AuthLayout>
  );
}
