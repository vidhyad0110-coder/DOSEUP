'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, Activity, Lock } from 'lucide-react';

const schema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await signIn(data.email, data.password);
      router.push('/dashboard');
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || 'Sign in failed';
      toast.error(msg.includes('invalid-credential') ? 'Invalid email or password' : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      {/* Logo — only shown on mobile (desktop sees hero panel) */}
      <div className="text-center mb-8 lg:hidden">
        <div
          className="inline-flex items-center justify-center w-20 h-20 rounded-3xl mb-4 text-4xl select-none"
          style={{
            background: 'linear-gradient(135deg, rgba(14,165,233,0.3), rgba(139,92,246,0.2))',
            border: '1px solid rgba(14,165,233,0.3)',
            boxShadow: '0 0 40px rgba(14,165,233,0.3)',
          }}
        >
          💊
        </div>
        <h1 className="text-3xl font-black gradient-text tracking-tight">DOSEUP</h1>
        <p className="text-muted-foreground mt-1 text-sm">Intelligent Medication Adherence</p>
      </div>

      {/* Card */}
      <div
        className="glass-card p-8"
        style={{
          border: '1px solid rgba(14,165,233,0.2)',
          boxShadow: '0 0 0 1px rgba(14,165,233,0.08), 0 24px 64px rgba(0,0,0,0.6), 0 0 80px rgba(14,165,233,0.06)',
        }}
      >
        <h2 className="text-xl font-semibold mb-6 text-center">Welcome Back</h2>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Email */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Email Address
            </label>
            <input
              {...register('email')}
              type="email"
              autoComplete="email"
              placeholder="your@email.com"
              className="w-full h-12 px-4 rounded-xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-guardian-500 focus:border-transparent transition-all text-base"
            />
            {errors.email && (
              <p className="text-rose-400 text-sm mt-1">{errors.email.message}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Password
            </label>
            <div className="relative">
              <input
                {...register('password')}
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                className="w-full h-12 px-4 pr-12 rounded-xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-guardian-500 focus:border-transparent transition-all text-base"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-rose-400 text-sm mt-1">{errors.password.message}</p>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="btn-elder-primary w-full"
          >
            {loading ? (
              <Activity className="w-5 h-5 animate-spin" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
            {loading ? 'Signing In…' : 'Sign In Securely'}
          </button>
        </form>

        <p className="text-center text-muted-foreground text-sm mt-6">
          Don&apos;t have an account?{' '}
          <Link href="/signup" className="text-guardian-400 hover:text-guardian-300 font-medium">
            Create Account
          </Link>
        </p>

      </div>

      {/* Trust badges */}
      <div className="flex items-center justify-center gap-6 mt-6">
        {['HIPAA Compliant', 'End-to-End Secure', 'PWA Ready'].map((badge) => (
          <span key={badge} className="text-xs text-muted-foreground flex items-center gap-1">
            <span className="text-guardian-500 text-[10px]">✦</span>
            {badge}
          </span>
        ))}
      </div>
    </div>
  );
}
