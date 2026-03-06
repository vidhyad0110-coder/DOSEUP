// ============================================================
// MEDGUARDIAN AI — Shared TypeScript Types
// ============================================================

import { Timestamp } from 'firebase/firestore';

// ---- User Profile ----
export interface UserProfile {
  uid: string;
  name: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  email: string;
  mobile: string;
  emergencyContact1: ContactPerson;
  emergencyContact2: ContactPerson;
  nurse?: ContactPerson | null;
  doctor?: ContactPerson | null;
  preferences: UserPreferences;
  consentGiven: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ContactPerson {
  name: string;
  phone: string;
  email?: string;
  relationship?: string;
}

export interface UserPreferences {
  smsReminderEnabled: boolean;
  callReminderEnabled: boolean;
  emailReminderEnabled: boolean;
  inAppEnabled: boolean;
  cameraVerificationEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart?: string; // "HH:mm"
  quietHoursEnd?: string;   // "HH:mm"
  confirmationWindowMinutes: number; // default 15
}

// ---- Medications ----
export interface Medication {
  id: string;
  uid: string;
  name: string;
  dosage: string;                       // e.g. "10mg"
  times: string[];                      // ["08:00","14:00","20:00"]
  frequency: 'daily' | 'weekly';
  weekDays?: number[];                  // 0=Sun … 6=Sat (for weekly)
  startDate: string;                    // ISO date "YYYY-MM-DD"
  endDate?: string | null;
  color?: string;                       // for UI theming
  notes?: string;
  createdAt: Timestamp;
}

// ---- Dose instances ----
export type DoseStatus = 'pending' | 'taken' | 'missed';
export type VerificationMethod = 'manual' | 'camera';
export type EscalationStage = 0 | 1 | 2 | 3 | 4;

export interface Dose {
  id: string;
  uid: string;
  medId: string;
  medName: string;
  dosage: string;
  scheduledAt: Timestamp;
  status: DoseStatus;
  takenAt?: Timestamp | null;
  verificationMethod?: VerificationMethod | null;
  reminderSentAt?: Timestamp | null;
  escalationStage: EscalationStage;    // 0=none,1=user,2=emergency,3=nurse,4=doctor
  nextActionAt?: Timestamp | null;
  createdAt: Timestamp;
}

// ---- Events / Timeline ----
export type EventType =
  | 'reminder_sms'
  | 'reminder_call'
  | 'reminder_email'
  | 'inapp_notification'
  | 'escalation_sms'
  | 'escalation_call'
  | 'escalation_email'
  | 'camera_detect'
  | 'manual_confirm'
  | 'ai_query'
  | 'dose_taken'
  | 'dose_missed';

export type EventTarget =
  | 'user'
  | 'emergency_contact_1'
  | 'emergency_contact_2'
  | 'nurse'
  | 'doctor';

export type EventStatus = 'queued' | 'sent' | 'failed' | 'demo';

export interface MedEvent {
  id: string;
  uid: string;
  doseId?: string;
  medName?: string;
  type: EventType;
  target: EventTarget;
  status: EventStatus;
  timestamp: Timestamp;
  meta?: Record<string, unknown>;
}

// ---- Scheduler ----
export interface SchedulerResult {
  processed: number;
  reminders: number;
  escalations: number;
  missed: number;
  errors: string[];
}

// ---- AI Chat ----
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

// ---- Camera Detection ----
export interface DetectionResult {
  detected: boolean;
  confidence: number;
  label?: string;
  boundingBox?: { x: number; y: number; width: number; height: number };
}

// ---- Adherence / Risk ----
export type RiskLevel = 'Low' | 'Medium' | 'High';

export interface AdherenceStats {
  percentage: number;
  riskLevel: RiskLevel;
  totalDoses: number;
  takenDoses: number;
  missedDoses: number;
}

export interface AdherenceTwin {
  riskLevel: RiskLevel;
  score: number;
  reasons: string[];
  prediction: string;
}

// ---- Notification Payload ----
export interface NotifyPayload {
  to: string;
  message: string;
  doseId?: string;
  uid?: string;
}
