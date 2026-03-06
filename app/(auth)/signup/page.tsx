'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { upsertUserProfile } from '@/lib/firebase/firestore';
import { toast } from 'sonner';
import { Shield, UserPlus, Activity, CheckCircle } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  age: z.coerce.number().min(1).max(120),
  gender: z.enum(['male', 'female', 'other']),
  mobile: z.string().min(10, 'Valid mobile number required'),
  email: z.string().email('Invalid email'),
  password: z.string().min(6, 'Minimum 6 characters'),
  confirmPassword: z.string(),
  emergencyContact1Name: z.string().min(2, 'Required'),
  emergencyContact1Phone: z.string().min(10, 'Required'),
  emergencyContact2Name: z.string().min(2, 'Required'),
  emergencyContact2Phone: z.string().min(10, 'Required'),
  consent: z.boolean().refine((v) => v, 'Consent is required'),
}).refine((d) => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type FormData = z.infer<typeof schema>;

const FIELD_CLASS =
  'w-full h-12 px-4 rounded-xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-guardian-500 focus:border-transparent transition-all text-base';

export default function SignupPage() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);

  const {
    register,
    handleSubmit,
    formState: { errors },
    trigger,
    watch,
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const user = await signUp(data.email, data.password);
      const now = Timestamp.now();
      await upsertUserProfile(user.uid, {
        uid: user.uid,
        name: data.name,
        age: data.age,
        gender: data.gender,
        email: data.email,
        mobile: data.mobile,
        emergencyContact1: { name: data.emergencyContact1Name, phone: data.emergencyContact1Phone },
        emergencyContact2: { name: data.emergencyContact2Name, phone: data.emergencyContact2Phone },
        nurse: null,
        doctor: null,
        preferences: {
          smsReminderEnabled: true,
          callReminderEnabled: true,
          emailReminderEnabled: true,
          inAppEnabled: true,
          cameraVerificationEnabled: true,
          quietHoursEnabled: false,
          confirmationWindowMinutes: 15,
        },
        consentGiven: true,
        createdAt: now,
        updatedAt: now,
      });
      toast.success('Account created! Welcome to DOSEUP.');
      router.push('/profile');
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message || 'Sign up failed');
    } finally {
      setLoading(false);
    }
  };

  const handleNext = async () => {
    const valid = await trigger(['name', 'age', 'gender', 'mobile', 'email', 'password', 'confirmPassword']);
    if (valid) setStep(2);
  };

  return (
    <div className="w-full max-w-lg">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-guardian-500/20 border border-guardian-500/30 mb-4">
          <Shield className="w-10 h-10 text-guardian-400" />
        </div>
        <h1 className="text-3xl font-bold gradient-text">DOSEUP</h1>
        <p className="text-muted-foreground mt-1">Create Your Care Profile</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-6 justify-center">
        {[1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all ${
                step >= s
                  ? 'bg-guardian-500 text-white'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {step > s ? <CheckCircle className="w-4 h-4" /> : s}
            </div>
            <span className={`text-sm ${step >= s ? 'text-guardian-400' : 'text-muted-foreground'}`}>
              {s === 1 ? 'Personal Info' : 'Emergency Contacts'}
            </span>
            {s < 2 && <div className="w-8 h-px bg-border mx-1" />}
          </div>
        ))}
      </div>

      <div className="glass-card p-8 neon-border">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Step 1 */}
          {step === 1 && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">Full Name</label>
                  <input {...register('name')} placeholder="Margaret Johnson" className={FIELD_CLASS} />
                  {errors.name && <p className="text-rose-400 text-sm mt-1">{errors.name.message}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">Age</label>
                  <input {...register('age')} type="text" inputMode="numeric" pattern="[0-9]*" placeholder="72" className={FIELD_CLASS} />
                  {errors.age && <p className="text-rose-400 text-sm mt-1">{errors.age.message}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Gender</label>
                <select {...register('gender')} className={FIELD_CLASS}>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Mobile Number</label>
                <input {...register('mobile')} type="tel" placeholder="+1 555 000 0000" className={FIELD_CLASS} />
                {errors.mobile && <p className="text-rose-400 text-sm mt-1">{errors.mobile.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Email Address</label>
                <input {...register('email')} type="email" placeholder="margaret@email.com" className={FIELD_CLASS} />
                {errors.email && <p className="text-rose-400 text-sm mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Password</label>
                <input {...register('password')} type="password" placeholder="••••••••" className={FIELD_CLASS} />
                {errors.password && <p className="text-rose-400 text-sm mt-1">{errors.password.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Confirm Password</label>
                <input {...register('confirmPassword')} type="password" placeholder="••••••••" className={FIELD_CLASS} />
                {errors.confirmPassword && <p className="text-rose-400 text-sm mt-1">{errors.confirmPassword.message}</p>}
              </div>

              <button type="button" onClick={handleNext} className="btn-elder-primary w-full">
                Continue to Emergency Contacts
              </button>
            </>
          )}

          {/* Step 2 */}
          {step === 2 && (
            <>
              <div className="p-4 rounded-xl bg-guardian-500/10 border border-guardian-500/20 mb-2">
                <p className="text-sm text-guardian-300">
                  Emergency contacts will be called AND texted if you miss a dose. Please ensure they know and consent.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Emergency Contact 1 — Name</label>
                <input {...register('emergencyContact1Name')} placeholder="David Johnson (Son)" className={FIELD_CLASS} />
                {errors.emergencyContact1Name && <p className="text-rose-400 text-sm mt-1">{errors.emergencyContact1Name.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Emergency Contact 1 — Phone</label>
                <input {...register('emergencyContact1Phone')} type="tel" placeholder="+1 555 000 0001" className={FIELD_CLASS} />
                {errors.emergencyContact1Phone && <p className="text-rose-400 text-sm mt-1">{errors.emergencyContact1Phone.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Emergency Contact 2 — Name</label>
                <input {...register('emergencyContact2Name')} placeholder="Susan Miller (Daughter)" className={FIELD_CLASS} />
                {errors.emergencyContact2Name && <p className="text-rose-400 text-sm mt-1">{errors.emergencyContact2Name.message}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Emergency Contact 2 — Phone</label>
                <input {...register('emergencyContact2Phone')} type="tel" placeholder="+1 555 000 0002" className={FIELD_CLASS} />
                {errors.emergencyContact2Phone && <p className="text-rose-400 text-sm mt-1">{errors.emergencyContact2Phone.message}</p>}
              </div>

              {/* Consent */}
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <input
                  {...register('consent')}
                  type="checkbox"
                  id="consent"
                  className="mt-1 w-5 h-5 rounded accent-guardian-500 cursor-pointer"
                />
                <label htmlFor="consent" className="text-sm text-muted-foreground cursor-pointer leading-relaxed">
                  I confirm that all emergency contacts, nurse, and doctor listed have been informed and have consented to receive
                  SMS messages and phone calls in case of a missed medication dose.
                </label>
              </div>
              {errors.consent && <p className="text-rose-400 text-sm">{errors.consent.message}</p>}

              <div className="flex gap-3">
                <button type="button" onClick={() => setStep(1)} className="flex-1 h-12 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:border-guardian-500/50 transition-all">
                  Back
                </button>
                <button type="submit" disabled={loading} className="flex-1 btn-elder-success">
                  {loading ? <Activity className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" />}
                  {loading ? 'Creating…' : 'Create Account'}
                </button>
              </div>
            </>
          )}
        </form>

        <p className="text-center text-muted-foreground text-sm mt-4">
          Already have an account?{' '}
          <Link href="/login" className="text-guardian-400 hover:text-guardian-300 font-medium">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
