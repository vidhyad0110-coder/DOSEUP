'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getMedications, addMedication, updateMedication, deleteMedication } from '@/lib/firebase/firestore';
import type { Medication } from '@/types';
import { toast } from 'sonner';
import { Plus, Pill, Pencil, Trash2, Clock, Calendar, ChevronRight } from 'lucide-react';
import { MedicationModal } from '@/components/medications/MedicationModal';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

const MED_COLORS = [
  'bg-guardian-500/20 border-guardian-500/30 text-guardian-400',
  'bg-emerald-500/20 border-emerald-500/30 text-emerald-400',
  'bg-amber-500/20 border-amber-500/30 text-amber-400',
  'bg-rose-500/20 border-rose-500/30 text-rose-400',
  'bg-purple-500/20 border-purple-500/30 text-purple-400',
];

export default function MedicationsPage() {
  const { user } = useAuth();
  const [medications, setMedications] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const meds = await getMedications(user.uid);
      setMedications(meds);
    } catch {
      toast.error('Failed to load medications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [user]);

  const handleAdd = async (data: Omit<Medication, 'id' | 'uid' | 'createdAt'>) => {
    if (!user) return;
    try {
      await addMedication(user.uid, data);
      toast.success(`${data.name} added!`);
      setModalOpen(false);
      load();
    } catch {
      toast.error('Failed to add medication');
    }
  };

  const handleUpdate = async (id: string, data: Partial<Medication>) => {
    try {
      await updateMedication(id, data);
      toast.success('Medication updated');
      setModalOpen(false);
      setEditingMed(null);
      load();
    } catch {
      toast.error('Failed to update medication');
    }
  };

  const handleDelete = async (med: Medication) => {
    if (!confirm(`Delete ${med.name}?`)) return;
    try {
      await deleteMedication(med.id);
      toast.success(`${med.name} removed`);
      load();
    } catch {
      toast.error('Failed to delete');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">My Medications</h2>
          <p className="text-muted-foreground text-sm mt-0.5">{medications.length} medication{medications.length !== 1 ? 's' : ''} tracked</p>
        </div>
        <button
          onClick={() => { setEditingMed(null); setModalOpen(true); }}
          className="btn-elder-primary"
        >
          <Plus className="w-5 h-5" />
          Add Medication
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl skeleton" />
          ))}
        </div>
      )}

      {/* Empty */}
      {!loading && medications.length === 0 && (
        <div className="glass-card p-12 text-center">
          <Pill className="w-14 h-14 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-xl font-semibold text-muted-foreground">No medications added yet</p>
          <p className="text-sm text-muted-foreground mt-1 mb-6">
            Add your first medication to start tracking
          </p>
          <button
            onClick={() => setModalOpen(true)}
            className="btn-elder-primary mx-auto"
          >
            <Plus className="w-5 h-5" />
            Add First Medication
          </button>
        </div>
      )}

      {/* Medication list */}
      {!loading && (
        <div className="space-y-3">
          {medications.map((med, index) => (
            <div
              key={med.id}
              className="glass-card p-5 flex items-center justify-between gap-4 hover:border-guardian-500/30 transition-all"
            >
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <div
                  className={cn(
                    'w-12 h-12 rounded-2xl flex items-center justify-center border flex-shrink-0 text-lg font-bold',
                    MED_COLORS[index % MED_COLORS.length]
                  )}
                >
                  {med.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-lg">{med.name}</p>
                    <span className="text-sm text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                      {med.dosage}
                    </span>
                    <span className={cn(
                      'text-xs px-2 py-0.5 rounded-full border capitalize',
                      MED_COLORS[index % MED_COLORS.length]
                    )}>
                      {med.frequency}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 mt-1 flex-wrap">
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Clock className="w-3.5 h-3.5" />
                      {med.times.join(' · ')}
                    </span>
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <Calendar className="w-3.5 h-3.5" />
                      From {med.startDate}
                      {med.endDate ? ` to ${med.endDate}` : ' (ongoing)'}
                    </span>
                  </div>
                  {med.notes && (
                    <p className="text-xs text-muted-foreground mt-1 italic">{med.notes}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={() => { setEditingMed(med); setModalOpen(true); }}
                  className="w-9 h-9 rounded-xl bg-muted hover:bg-accent flex items-center justify-center text-muted-foreground hover:text-foreground transition-all"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(med)}
                  className="w-9 h-9 rounded-xl bg-muted hover:bg-rose-500/20 flex items-center justify-center text-muted-foreground hover:text-rose-400 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      <MedicationModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditingMed(null); }}
        onSave={editingMed
          ? (data) => handleUpdate(editingMed.id, data)
          : handleAdd}
        initialData={editingMed ?? undefined}
      />
    </div>
  );
}
