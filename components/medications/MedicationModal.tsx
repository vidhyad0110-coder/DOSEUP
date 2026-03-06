'use client';

import { useEffect, useState } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Medication } from '@/types';
import { X, Plus, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

const schema = z.object({
  name: z.string().min(1, 'Medication name required'),
  dosage: z.string().min(1, 'Dosage required (e.g. 10mg)'),
  times: z.array(z.object({ value: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:MM') })).min(1),
  frequency: z.enum(['daily', 'weekly']),
  weekDays: z.array(z.number()).optional(),
  startDate: z.string().min(1, 'Start date required'),
  endDate: z.string().optional(),
  notes: z.string().optional(),
});
type FormData = z.infer<typeof schema>;

const FIELD = 'w-full h-12 px-4 rounded-xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-guardian-500 focus:border-transparent transition-all text-base';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Props {
  open: boolean;
  onClose: () => void;
  onSave: (data: Omit<Medication, 'id' | 'uid' | 'createdAt'>) => void;
  initialData?: Medication;
}

export function MedicationModal({ open, onClose, onSave, initialData }: Props) {
  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      dosage: '',
      times: [{ value: '08:00' }],
      frequency: 'daily',
      weekDays: [],
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      notes: '',
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'times' });
  const frequency = watch('frequency');

  useEffect(() => {
    if (initialData) {
      reset({
        name: initialData.name,
        dosage: initialData.dosage,
        times: initialData.times.map((t) => ({ value: t })),
        frequency: initialData.frequency,
        weekDays: initialData.weekDays ?? [],
        startDate: initialData.startDate,
        endDate: initialData.endDate ?? '',
        notes: initialData.notes ?? '',
      });
    } else {
      reset({
        name: '',
        dosage: '',
        times: [{ value: '08:00' }],
        frequency: 'daily',
        weekDays: [],
        startDate: new Date().toISOString().split('T')[0],
        endDate: '',
        notes: '',
      });
    }
  }, [initialData, reset, open]);

  const onSubmit = (data: FormData) => {
    onSave({
      name: data.name,
      dosage: data.dosage,
      times: data.times.map((t) => t.value),
      frequency: data.frequency,
      weekDays: data.weekDays,
      startDate: data.startDate,
      endDate: data.endDate || null,
      notes: data.notes,
    } as Omit<Medication, 'id' | 'uid' | 'createdAt'>);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-y-auto max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h3 className="text-xl font-bold">
            {initialData ? 'Edit Medication' : 'Add New Medication'}
          </h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-muted hover:bg-accent flex items-center justify-center transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-muted-foreground mb-2">Medication Name *</label>
              <input {...register('name')} placeholder="Metformin" className={FIELD} />
              {errors.name && <p className="text-rose-400 text-sm mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Dosage *</label>
              <input {...register('dosage')} placeholder="500mg" className={FIELD} />
              {errors.dosage && <p className="text-rose-400 text-sm mt-1">{errors.dosage.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Frequency *</label>
              <select {...register('frequency')} className={FIELD}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          {/* Weekly day picker */}
          {frequency === 'weekly' && (
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Days of Week</label>
              <Controller
                control={control}
                name="weekDays"
                render={({ field }) => (
                  <div className="flex gap-2 flex-wrap">
                    {DAYS.map((day, idx) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          const current = field.value ?? [];
                          field.onChange(
                            current.includes(idx)
                              ? current.filter((d) => d !== idx)
                              : [...current, idx]
                          );
                        }}
                        className={cn(
                          'w-10 h-10 rounded-xl text-sm font-medium border transition-all',
                          (field.value ?? []).includes(idx)
                            ? 'bg-guardian-500 border-guardian-400 text-white'
                            : 'bg-muted border-border text-muted-foreground hover:border-guardian-500/50'
                        )}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                )}
              />
            </div>
          )}

          {/* Dose times */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-muted-foreground">Dose Times *</label>
              <button
                type="button"
                onClick={() => append({ value: '12:00' })}
                className="flex items-center gap-1 text-xs text-guardian-400 hover:text-guardian-300 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Time
              </button>
            </div>
            <div className="space-y-2">
              {fields.map((field, index) => (
                <div key={field.id} className="flex items-center gap-2">
                  <input
                    {...register(`times.${index}.value`)}
                    type="time"
                    className={cn(FIELD, 'flex-1')}
                  />
                  {fields.length > 1 && (
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      className="w-12 h-12 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 flex items-center justify-center text-rose-400 transition-all flex-shrink-0"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {errors.times && <p className="text-rose-400 text-sm mt-1">All times must be in HH:MM format</p>}
          </div>

          {/* Date range */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">Start Date *</label>
              <input {...register('startDate')} type="date" className={FIELD} />
              {errors.startDate && <p className="text-rose-400 text-sm mt-1">{errors.startDate.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">End Date (optional)</label>
              <input {...register('endDate')} type="date" className={FIELD} />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">Notes (optional)</label>
            <textarea
              {...register('notes')}
              placeholder="Take with food, etc."
              rows={2}
              className="w-full px-4 py-3 rounded-xl bg-input border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-guardian-500 focus:border-transparent transition-all text-base resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 h-12 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:border-guardian-500/50 transition-all font-medium">
              Cancel
            </button>
            <button type="submit" className="flex-1 btn-elder-primary">
              {initialData ? 'Save Changes' : 'Add Medication'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
