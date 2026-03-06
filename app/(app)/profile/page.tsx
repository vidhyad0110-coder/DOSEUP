'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { upsertUserProfile } from '@/lib/firebase/firestore';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Timestamp } from 'firebase/firestore';
import { Save, User, Phone, Bell, Camera, Moon, ShieldAlert, Stethoscope } from 'lucide-react';
import type { UserProfile } from '@/types';
import { maskPhone, cn } from '@/lib/utils';

const schema = z.object({
  name: z.string().min(2),
  age: z.coerce.number().min(1).max(120),
  gender: z.enum(['male', 'female', 'other']),
  mobile: z.string().min(10),
  emergencyContact1Name: z.string().optional().default(''),
  emergencyContact1Phone: z.string().optional().default(''),
  emergencyContact1Email: z.string().email().optional().or(z.literal('')),
  emergencyContact2Name: z.string().optional().default(''),
  emergencyContact2Phone: z.string().optional().default(''),
  emergencyContact2Email: z.string().email().optional().or(z.literal('')),
  nurseName: z.string().optional(),
  nursePhone: z.string().optional(),
  nurseEmail: z.string().email().optional().or(z.literal('')),
  doctorName: z.string().optional(),
  doctorPhone: z.string().optional(),
  doctorEmail: z.string().email().optional().or(z.literal('')),
  smsReminderEnabled: z.boolean(),
  callReminderEnabled: z.boolean(),
  emailReminderEnabled: z.boolean(),
  inAppEnabled: z.boolean(),
  cameraVerificationEnabled: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietHoursStart: z.string().optional(),
  quietHoursEnd: z.string().optional(),
  confirmationWindowMinutes: z.coerce.number().min(5).max(60),
  consentGiven: z.boolean(),
});
type FormData = z.infer<typeof schema>;

const FIELD = 'w-full h-12 px-4 rounded-xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-guardian-500 focus:border-transparent transition-all';

function ToggleSwitch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-border/50 last:border-0">
      <div>
        <p className="font-medium text-sm">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={cn(
          'relative w-12 h-6 rounded-full transition-all duration-200 flex-shrink-0',
          checked ? 'bg-guardian-500' : 'bg-muted'
        )}
      >
        <span className={cn(
          'absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200',
          checked ? 'left-6' : 'left-0.5'
        )} />
      </button>
    </div>
  );
}

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  const { register, handleSubmit, reset, control, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      age: 65,
      gender: 'female',
      mobile: '',
      emergencyContact1Name: '',
      emergencyContact1Phone: '',
      emergencyContact1Email: '',
      emergencyContact2Name: '',
      emergencyContact2Phone: '',
      emergencyContact2Email: '',
      nurseName: '',
      nursePhone: '',
      nurseEmail: '',
      doctorName: '',
      doctorPhone: '',
      doctorEmail: '',
      smsReminderEnabled: true,
      callReminderEnabled: true,
      emailReminderEnabled: true,
      inAppEnabled: true,
      cameraVerificationEnabled: true,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      confirmationWindowMinutes: 15,
      consentGiven: false,
    },
  });

  const quietHoursEnabled = watch('quietHoursEnabled');

  useEffect(() => {
    if (profile) {
      reset({
        name: profile.name ?? '',
        age: profile.age ?? 65,
        gender: profile.gender ?? 'female',
        mobile: profile.mobile ?? '',
        emergencyContact1Name: profile.emergencyContact1?.name ?? '',
        emergencyContact1Phone: profile.emergencyContact1?.phone ?? '',
        emergencyContact1Email: profile.emergencyContact1?.email ?? '',
        emergencyContact2Name: profile.emergencyContact2?.name ?? '',
        emergencyContact2Phone: profile.emergencyContact2?.phone ?? '',
        emergencyContact2Email: profile.emergencyContact2?.email ?? '',
        nurseName: profile.nurse?.name ?? '',
        nursePhone: profile.nurse?.phone ?? '',
        nurseEmail: profile.nurse?.email ?? '',
        doctorName: profile.doctor?.name ?? '',
        doctorPhone: profile.doctor?.phone ?? '',
        doctorEmail: profile.doctor?.email ?? '',
        smsReminderEnabled: profile.preferences?.smsReminderEnabled ?? true,
        callReminderEnabled: profile.preferences?.callReminderEnabled ?? true,
        emailReminderEnabled: profile.preferences?.emailReminderEnabled ?? true,
        inAppEnabled: profile.preferences?.inAppEnabled ?? true,
        cameraVerificationEnabled: profile.preferences?.cameraVerificationEnabled ?? true,
        quietHoursEnabled: profile.preferences?.quietHoursEnabled ?? false,
        quietHoursStart: profile.preferences?.quietHoursStart ?? '22:00',
        quietHoursEnd: profile.preferences?.quietHoursEnd ?? '07:00',
        confirmationWindowMinutes: profile.preferences?.confirmationWindowMinutes ?? 15,
        consentGiven: profile.consentGiven ?? false,
      });
    }
  }, [profile, reset]);

  const onSubmit = async (data: FormData) => {
    if (!user) return;
    setLoading(true);
    try {
      await upsertUserProfile(user.uid, {
        name: data.name,
        age: data.age,
        gender: data.gender,
        mobile: data.mobile,
        emergencyContact1: { name: data.emergencyContact1Name, phone: data.emergencyContact1Phone, email: data.emergencyContact1Email || undefined },
        emergencyContact2: { name: data.emergencyContact2Name, phone: data.emergencyContact2Phone, email: data.emergencyContact2Email || undefined },
        nurse: data.nurseName ? { name: data.nurseName, phone: data.nursePhone ?? '', email: data.nurseEmail || undefined } : null,
        doctor: data.doctorName ? { name: data.doctorName, phone: data.doctorPhone ?? '', email: data.doctorEmail || undefined } : null,
        preferences: {
          smsReminderEnabled: data.smsReminderEnabled,
          callReminderEnabled: data.callReminderEnabled,
          emailReminderEnabled: data.emailReminderEnabled,
          inAppEnabled: data.inAppEnabled,
          cameraVerificationEnabled: data.cameraVerificationEnabled,
          quietHoursEnabled: data.quietHoursEnabled,
          quietHoursStart: data.quietHoursStart,
          quietHoursEnd: data.quietHoursEnd,
          confirmationWindowMinutes: data.confirmationWindowMinutes,
        },
        consentGiven: data.consentGiven,
        updatedAt: Timestamp.now(),
      });
      await refreshProfile();
      toast.success('Profile saved!');
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      toast.error('Failed to save profile');
    } finally {
      setLoading(false);
    }
  };

  const Section = ({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) => (
    <div className="glass-card p-6 space-y-4">
      <h3 className="font-semibold text-lg flex items-center gap-2">
        <span className="text-guardian-400">{icon}</span>
        {title}
      </h3>
      {children}
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">My Profile</h2>
          <p className="text-muted-foreground text-sm mt-0.5">Manage your care settings and preferences</p>
        </div>
        {profile && (
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-guardian-500 to-emerald-500 flex items-center justify-center text-xl font-black text-white">
              {profile.name?.charAt(0)}
            </div>
            <div>
              <p className="font-semibold">{profile.name}</p>
              <p className="text-xs text-muted-foreground">{maskPhone(profile.mobile)}</p>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Personal Info */}
        <Section title="Personal Information" icon={<User className="w-5 h-5" />}>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Full Name</label>
              <input {...register('name')} className={FIELD} />
              {errors.name && <p className="text-rose-400 text-sm mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Age</label>
              <input {...register('age')} type="text" inputMode="numeric" pattern="[0-9]*" className={FIELD} />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Gender</label>
              <select {...register('gender')} className={FIELD}>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Mobile Number <span className="text-rose-400">*</span></label>
              <input {...register('mobile')} type="tel" placeholder="+91XXXXXXXXXX  or  +1XXXXXXXXXX" className={FIELD} />
              <p className="text-xs text-muted-foreground mt-1">Must be in E.164 format starting with + and country code (e.g. +919876543210)</p>
            </div>
          </div>
        </Section>

        {/* Emergency Contacts */}
        <Section title="Emergency Contacts" icon={<ShieldAlert className="w-5 h-5" />}>
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 mb-2">
            <p className="text-sm text-rose-300">These contacts will ALWAYS receive both SMS + phone call when a dose is missed.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Contact 1 Name</label>
              <input {...register('emergencyContact1Name')} className={FIELD} />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Contact 1 Phone</label>
              <input {...register('emergencyContact1Phone')} type="tel" className={FIELD} />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Contact 1 Email <span className="text-muted-foreground/60">(for email alerts)</span></label>
              <input {...register('emergencyContact1Email')} type="email" placeholder="contact1@email.com" className={FIELD} />
              {errors.emergencyContact1Email && <p className="text-rose-400 text-sm mt-1">Enter a valid email</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Contact 2 Name</label>
              <input {...register('emergencyContact2Name')} className={FIELD} />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Contact 2 Phone</label>
              <input {...register('emergencyContact2Phone')} type="tel" className={FIELD} />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Contact 2 Email <span className="text-muted-foreground/60">(for email alerts)</span></label>
              <input {...register('emergencyContact2Email')} type="email" placeholder="contact2@email.com" className={FIELD} />
              {errors.emergencyContact2Email && <p className="text-rose-400 text-sm mt-1">Enter a valid email</p>}
            </div>
          </div>
        </Section>

        {/* Medical Team */}
        <Section title="Medical Team (Optional)" icon={<Stethoscope className="w-5 h-5" />}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Nurse Name</label>
              <input {...register('nurseName')} placeholder="Optional" className={FIELD} />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Nurse Phone</label>
              <input {...register('nursePhone')} type="tel" placeholder="Optional" className={FIELD} />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Nurse Email <span className="text-muted-foreground/60">(optional, for email alerts)</span></label>
              <input {...register('nurseEmail')} type="email" placeholder="nurse@hospital.com" className={FIELD} />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Doctor Name</label>
              <input {...register('doctorName')} placeholder="Optional" className={FIELD} />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Doctor Phone</label>
              <input {...register('doctorPhone')} type="tel" placeholder="Optional" className={FIELD} />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Doctor Email <span className="text-muted-foreground/60">(optional, for email alerts)</span></label>
              <input {...register('doctorEmail')} type="email" placeholder="doctor@clinic.com" className={FIELD} />
            </div>
          </div>
        </Section>

        {/* Notification Preferences */}
        <Section title="Notification Preferences" icon={<Bell className="w-5 h-5" />}>
          <Controller control={control} name="smsReminderEnabled" render={({ field }) => (
            <ToggleSwitch checked={field.value} onChange={field.onChange} label="SMS Reminders" description="Receive text message dose reminders" />
          )} />
          <Controller control={control} name="callReminderEnabled" render={({ field }) => (
            <ToggleSwitch checked={field.value} onChange={field.onChange} label="Phone Call Reminders" description="Receive automated voice call reminders" />
          )} />
          <Controller control={control} name="emailReminderEnabled" render={({ field }) => (
            <ToggleSwitch checked={field.value} onChange={field.onChange} label="Email Reminders" description="Receive Gmail email alerts for missed doses" />
          )} />
          <Controller control={control} name="inAppEnabled" render={({ field }) => (
            <ToggleSwitch checked={field.value} onChange={field.onChange} label="In-App Notifications" description="Show dose reminders within the app" />
          )} />
          <Controller control={control} name="cameraVerificationEnabled" render={({ field }) => (
            <ToggleSwitch checked={field.value} onChange={field.onChange} label="Camera Verification" description="Use camera to automatically confirm doses" />
          )} />
          <Controller control={control} name="quietHoursEnabled" render={({ field }) => (
            <ToggleSwitch checked={field.value} onChange={field.onChange} label="Quiet Hours" description="Pause non-urgent notifications at night" />
          )} />

          {quietHoursEnabled && (
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Quiet From</label>
                <input {...register('quietHoursStart')} type="time" className={FIELD} />
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Quiet Until</label>
                <input {...register('quietHoursEnd')} type="time" className={FIELD} />
              </div>
            </div>
          )}

          <div className="pt-2">
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Confirmation Window (minutes)
            </label>
            <input
              {...register('confirmationWindowMinutes')}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              className={cn(FIELD, 'w-32')}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Time window to confirm a dose before escalation starts (default: 15 min)
            </p>
          </div>
        </Section>

        {/* Consent */}
        <div className="glass-card p-5 border border-emerald-500/20 bg-emerald-500/5">
          <div className="flex items-start gap-3">
            <input {...register('consentGiven')} type="checkbox" id="consent" className="mt-1 w-5 h-5 accent-guardian-500 cursor-pointer" />
            <label htmlFor="consent" className="text-sm text-muted-foreground cursor-pointer leading-relaxed">
              I confirm that all emergency contacts, nurse, and doctor listed have been informed and have consented to receive
              automated SMS messages and phone calls in case of a missed medication dose.
            </label>
          </div>
          {errors.consentGiven && <p className="text-rose-400 text-sm mt-2">{errors.consentGiven.message}</p>}
        </div>

        <button type="submit" disabled={loading} className="btn-elder-primary w-full">
          {loading ? <span className="animate-spin">⟳</span> : <Save className="w-5 h-5" />}
          {loading ? 'Saving…' : saved ? '✅ Saved!' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
