'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Header } from '@/components/Header';
import { useEffect, useState, useCallback } from 'react';
import { FatigueAnalysisButton } from '@/components/FatigueAnalysisButton';
import { ArrowLeft, History, ChevronRight, Trash2 } from 'lucide-react';

interface SessionListItem {
  id: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  startTime: number;
  endTime?: number;
  isActive: boolean;
  dataCount?: number;
  data?: { emg: number; timestamp: number }[];
}

interface PatientRow {
  id: string;
  name: string;
  email: string;
  age?: number;
  gender?: string;
  heightM?: number;
  weightKg?: number;
  bmi?: number;
  isRecording: boolean;
}

export default function DoctorPatientSessionsPage() {
  const router = useRouter();
  const params = useParams();
  const patientId = typeof params?.patientId === 'string' ? params.patientId : '';
  const { user, isLoading: authLoading, isDoctor } = useAuth();
  const [patient, setPatient] = useState<PatientRow | null>(null);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!patientId) return;
    try {
      const [prs, srs] = await Promise.all([
        fetch('/api/patients'),
        fetch(`/api/sessions?patientId=${encodeURIComponent(patientId)}`),
      ]);
      const pjson = await prs.json();
      const sjson = await srs.json();
      const p = (pjson.patients as PatientRow[] | undefined)?.find((x) => x.id === patientId);
      setPatient(p ?? null);
      setSessions(sjson.success ? (sjson.sessions as SessionListItem[]) ?? [] : []);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
      return;
    }
    if (!authLoading && user && !isDoctor) {
      router.replace('/dashboard');
      return;
    }
    fetchData();
  }, [fetchData, authLoading, user, isDoctor, router]);

  useEffect(() => {
    const t = setInterval(fetchData, 3000);
    return () => clearInterval(t);
  }, [fetchData]);

  const formatRange = (s: SessionListItem) => {
    const start = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'medium',
      hour12: false,
    }).format(s.startTime);
    const endLabel = s.endTime
      ? new Intl.DateTimeFormat(undefined, { timeStyle: 'medium', hour12: false }).format(s.endTime)
      : '…';
    return `${start} → ${endLabel}`;
  };

  const durationSec = (s: SessionListItem) => {
    const end = s.endTime ?? (s.isActive ? Date.now() : s.startTime);
    return Math.max(0, Math.floor((end - s.startTime) / 1000));
  };

  const deleteSession = async (s: SessionListItem) => {
    if (!user?.id || deletingId) return;
    if (
      !window.confirm(
        `Delete this session (${formatRange(s)})? All samples and comments will be permanently removed.`
      )
    ) {
      return;
    }
    setDeletingId(s.id);
    try {
      const res = await fetch(
        `/api/sessions?sessionId=${encodeURIComponent(s.id)}&doctorId=${encodeURIComponent(user.id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!data.success) {
        window.alert(typeof data.message === 'string' ? data.message : 'Could not delete session.');
        return;
      }
      await fetchData();
    } finally {
      setDeletingId(null);
    }
  };

  if (authLoading || !user || !isDoctor) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-12 w-12 rounded-full border-b-2 border-red-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-10">
      <Header />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-wrap gap-4 items-center">
          <button
            type="button"
            onClick={() => router.push('/doctor')}
            className="btn-icon text-sm inline-flex gap-2"
          >
            <ArrowLeft className="w-4 h-4" /> Patients
          </button>
          <History className="w-6 h-6 text-emerald-500" />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {patient?.name ?? 'Patient'}
            </h1>
            <p className="text-xs text-slate-500">
              Sessions are listed newest first. Open one to view graphs, CSV, and comments.
            </p>
          </div>
        </div>

        {patient && (
          <div className="glass-card text-sm text-slate-600 dark:text-slate-300">
            <p>
              <span className="text-slate-400">Email:</span> {patient.email}
            </p>
            <p className="mt-1">
              {patient.age != null && <span>{patient.age} yrs</span>}
              {patient.gender && <span className="capitalize ml-3">{patient.gender}</span>}
              {patient.heightM != null && <span className="ml-3">{patient.heightM} m</span>}
              {patient.weightKg != null && <span className="ml-3">{patient.weightKg} kg</span>}
              {patient.bmi != null && <span className="ml-3">BMI {patient.bmi}</span>}
              {patient.isRecording && (
                <span className="ml-3 text-green-600 dark:text-green-400 font-medium">
                  Currently recording
                </span>
              )}
            </p>
          </div>
        )}

        {loading ? (
          <p className="text-slate-500">Loading sessions…</p>
        ) : sessions.length === 0 ? (
          <p className="text-slate-500">No sessions yet for this patient.</p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((s) => (
              <li key={s.id}>
                <div className="glass-card overflow-hidden rounded-xl">
                  {/* flex-wrap + basis-full on result panel stacks content below each session row */}
                  <div className="flex flex-wrap items-center">
                    <Link
                      href={`/doctor/patients/${patientId}/session/${s.id}`}
                      className="flex flex-wrap flex-1 min-w-[200px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-slate-900 dark:text-white">
                            {formatRange(s)}
                          </span>
                          {s.isActive && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/15 text-green-600 dark:text-green-400">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {s.dataCount ?? s.data?.length ?? 0} samples • {durationSec(s)} s
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-sm text-red-500 font-medium shrink-0">
                        View <ChevronRight className="w-4 h-4" />
                      </span>
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 px-2 pb-2 sm:px-3 sm:pb-0 sm:py-1">
                      <FatigueAnalysisButton sessionId={s.id} doctorId={user.id} variant="list" />
                      <button
                        type="button"
                        disabled={deletingId === s.id}
                        onClick={() => deleteSession(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/40 text-sm text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                        aria-label="Delete session"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        {deletingId === s.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
