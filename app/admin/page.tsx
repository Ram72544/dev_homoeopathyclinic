"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Search,
  Plus,
  Download,
  Filter,
  Eye,
  Edit,
  Trash2,
  Calendar,
  Phone,
  PlusCircle,
  Stethoscope,
  XCircle,
  RefreshCw,
  PenTool,
  Loader2,
  Bell,
  CheckCircle2,
  X,
} from "lucide-react";
import { PatientRecord, PatientFormData } from "@/lib/patient-types";
import type { ConsultationBooking } from "@/lib/booking-store";
import { getLocalDateISO } from "@/lib/local-date";
import { isPlaceholderPrescription } from "@/lib/patient-history";
import {
  getPatients,
  getPatientById,
  fetchFullPatientsForExport,
  createPatient,
  updatePatient,
  deletePatient,
} from "@/lib/patient-service";
import dynamic from "next/dynamic";
import { AdminHeader } from "@/components/admin/admin-header";
import { PatientStats } from "@/components/admin/patient-stats";

const PatientFormModal = dynamic(
  () => import("@/components/admin/patient-form-modal").then((m) => m.PatientFormModal),
  { ssr: false }
);
const PatientDetailModal = dynamic(
  () => import("@/components/admin/patient-detail-modal").then((m) => m.PatientDetailModal),
  { ssr: false }
);
const DeleteConfirmModal = dynamic(
  () => import("@/components/admin/delete-confirm-modal").then((m) => m.DeleteConfirmModal),
  { ssr: false }
);
const FirebaseStatusModal = dynamic(
  () => import("@/components/admin/firebase-status-modal").then((m) => m.FirebaseStatusModal),
  { ssr: false }
);

const SEEN_FOLLOWUP_STORAGE_KEY = "dsh_seen_followup_badges_v1";

type SeenFollowUpKeys = {
  scheduled: string[];
  overdue: string[];
};

export default function AdminDashboardPage() {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [bookings, setBookings] = useState<ConsultationBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFirestoreLive, setIsFirestoreLive] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [loadingFormPatientId, setLoadingFormPatientId] = useState<string | null>(null);
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);
  const [activeBookingRef, setActiveBookingRef] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"patients" | "bookings">("patients");
  const [bookingStatusFilter, setBookingStatusFilter] = useState<
    "all" | "pending" | "confirmed" | "archived"
  >("all");
  const [bookingSearchQuery, setBookingSearchQuery] = useState("");

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState<string>("all");
  const [followUpFilter, setFollowUpFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("newest");
  const [seenFollowUps, setSeenFollowUps] = useState<SeenFollowUpKeys>({
    scheduled: [],
    overdue: [],
  });

  function readSeenFollowUpsFromStorage(): SeenFollowUpKeys {
    try {
      const raw = window.localStorage.getItem(SEEN_FOLLOWUP_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SeenFollowUpKeys>;
        return {
          scheduled: Array.isArray(parsed.scheduled) ? parsed.scheduled : [],
          overdue: Array.isArray(parsed.overdue) ? parsed.overdue : [],
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return { scheduled: [], overdue: [] };
  }

  function persistSeenFollowUps(next: SeenFollowUpKeys) {
    setSeenFollowUps(next);
    try {
      window.localStorage.setItem(SEEN_FOLLOWUP_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }

  // Modals State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit" | "revisit">("create");
  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(null);

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);

  // Load Patients & Consultation Bookings
  async function fetchBookingsWithStatus(): Promise<{
    bookings: ConsultationBooking[];
    error: string | null;
  }> {
    try {
      const res = await fetch("/api/admin/bookings", { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        return {
          bookings: [],
          error: body?.error || `Failed to load consultation bookings (${res.status}).`,
        };
      }
      const data = (await res.json().catch(() => null)) as {
        bookings?: ConsultationBooking[];
      } | null;
      return {
        bookings: Array.isArray(data?.bookings) ? data.bookings : [],
        error: null,
      };
    } catch {
      return {
        bookings: [],
        error: "Unable to reach the consultation bookings service.",
      };
    }
  }

  async function loadPatients(showSpinner = true) {
    if (showSpinner) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      const [result, bookingsResult] = await Promise.all([
        getPatients(),
        fetchBookingsWithStatus(),
      ]);
      setPatients(result.patients);
      if (!bookingsResult.error) {
        setBookings(bookingsResult.bookings);
      }
      setBookingsError(bookingsResult.error);
      setIsFirestoreLive(result.source === "firestore");
      setFirestoreError(result.firestoreError || null);
      setDashboardError(null);
    } catch (err) {
      console.error("Failed to load patient records:", err);
      setDashboardError("Unable to load clinical records. Please refresh.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const [result, bookingsResult] = await Promise.all([
          getPatients(),
          fetchBookingsWithStatus(),
        ]);
        if (!ignore) {
          setSeenFollowUps(readSeenFollowUpsFromStorage());
          setPatients(result.patients);
          setBookings(bookingsResult.bookings);
          setBookingsError(bookingsResult.error);
          setIsFirestoreLive(result.source === "firestore");
          setFirestoreError(result.firestoreError || null);
          setIsLoading(false);
        }
      } catch (err) {
        if (!ignore) {
          console.error("Failed to load patient records:", err);
          setDashboardError("Unable to load clinical records. Please refresh.");
          setIsLoading(false);
        }
      }
    }
    init();
    return () => {
      ignore = true;
    };
  }, []);

  const followUpKeys = useMemo(() => {
    const todayStr = getLocalDateISO();
    const scheduled: string[] = [];
    const overdue: string[] = [];
    for (const p of patients) {
      if (!p.nextFollowUpDate) continue;
      const key = `${p.id}:${p.nextFollowUpDate}`;
      if (p.nextFollowUpDate >= todayStr) scheduled.push(key);
      else overdue.push(key);
    }
    return { scheduled, overdue };
  }, [patients]);

  const unreadUpcomingCount = useMemo(() => {
    const seen = new Set(seenFollowUps.scheduled);
    return followUpKeys.scheduled.filter((k) => !seen.has(k)).length;
  }, [followUpKeys.scheduled, seenFollowUps.scheduled]);

  const unreadOverdueCount = useMemo(() => {
    const seen = new Set(seenFollowUps.overdue);
    return followUpKeys.overdue.filter((k) => !seen.has(k)).length;
  }, [followUpKeys.overdue, seenFollowUps.overdue]);

  function handleFollowUpFilterSelect(nextFilter: string) {
    setFollowUpFilter(nextFilter);
    if (nextFilter === "scheduled" && followUpKeys.scheduled.length > 0) {
      const merged = Array.from(new Set([...seenFollowUps.scheduled, ...followUpKeys.scheduled]));
      persistSeenFollowUps({ ...seenFollowUps, scheduled: merged });
    } else if (nextFilter === "overdue" && followUpKeys.overdue.length > 0) {
      const merged = Array.from(new Set([...seenFollowUps.overdue, ...followUpKeys.overdue]));
      persistSeenFollowUps({ ...seenFollowUps, overdue: merged });
    }
  }

  async function openPatientDetail(patient: PatientRecord) {
    setSelectedPatient(patient);
    setIsDetailOpen(true);
    setIsDetailLoading(true);
    if (patient.nextFollowUpDate) {
      const todayStr = getLocalDateISO();
      const key = `${patient.id}:${patient.nextFollowUpDate}`;
      if (patient.nextFollowUpDate >= todayStr && !seenFollowUps.scheduled.includes(key)) {
        persistSeenFollowUps({
          ...seenFollowUps,
          scheduled: [...seenFollowUps.scheduled, key],
        });
      } else if (patient.nextFollowUpDate < todayStr && !seenFollowUps.overdue.includes(key)) {
        persistSeenFollowUps({
          ...seenFollowUps,
          overdue: [...seenFollowUps.overdue, key],
        });
      }
    }
    try {
      const full = await getPatientById(patient.id);
      setSelectedPatient((curr) => (curr?.id === full.id ? full : curr));
    } catch {
      // Keep summary record visible if detail fetch fails
    } finally {
      setIsDetailLoading(false);
    }
  }

  async function openPatientFormWithFullData(
    patient: PatientRecord,
    mode: "edit" | "revisit"
  ) {
    if (loadingFormPatientId) return;
    setDashboardError(null);
    setLoadingFormPatientId(patient.id);
    try {
      const full = await getPatientById(patient.id);
      setActiveBookingRef(null);
      setSelectedPatient(full);
      setFormMode(mode);
      setIsFormOpen(true);
    } catch (err) {
      setDashboardError(
        err instanceof Error
          ? err.message
          : "Could not load full patient chart before editing."
      );
    } finally {
      setLoadingFormPatientId(null);
    }
  }

  const pendingBookings = useMemo(
    () => bookings.filter((b) => b.status === "pending"),
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    const q = bookingSearchQuery.toLowerCase().trim();
    return bookings.filter((b) => {
      if (bookingStatusFilter !== "all" && b.status !== bookingStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${b.name} ${b.phone} ${b.referenceId} ${b.concernLabel} ${b.slot} ${b.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, bookingStatusFilter, bookingSearchQuery]);

  async function handleBookingStatus(
    referenceId: string,
    status: "confirmed" | "archived"
  ): Promise<boolean> {
    if (updatingBookingId === referenceId) return false;
    setUpdatingBookingId(referenceId);
    setDashboardError(null);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceId, status }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setDashboardError(
          data?.error ||
            "Unable to update consultation request status. Please refresh and try again."
        );
        return false;
      }
      setBookings((prev) =>
        prev.map((b) => (b.referenceId === referenceId ? { ...b, status } : b))
      );
      return true;
    } catch {
      setDashboardError(
        "Unable to update consultation request status. Please check your connection and try again."
      );
      return false;
    } finally {
      setUpdatingBookingId((prev) => (prev === referenceId ? null : prev));
    }
  }

  function handleConvertBookingToPatient(b: ConsultationBooking) {
    setActiveBookingRef(b.referenceId);
    const todayIso = getLocalDateISO();
    setSelectedPatient({
      id: "",
      patientNo: "",
      fullName: b.name,
      age: "",
      gender: "Female",
      phone: b.phone,
      address: "",
      chiefComplaints: b.notes || b.concernLabel,
      visitDate: todayIso,
      diagnosis: b.concernLabel,
      prescription: "",
      totalVisits: 1,
      visitHistory: [],
      createdAt: b.createdAt,
      updatedAt: b.createdAt,
    });
    setFormMode("create");
    setIsFormOpen(true);
  }

  // Filtered & Sorted Patients
  const filteredPatients = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const todayStr = getLocalDateISO();

    return patients
      .filter((p) => {
        // Search query match (Name, Phone, PatientNo, Diagnosis, Complaints)
        if (q) {
          const nameMatch = p.fullName.toLowerCase().includes(q);
          const phoneMatch = p.phone.toLowerCase().includes(q);
          const noMatch = p.patientNo.toLowerCase().includes(q);
          const diagMatch = p.diagnosis.toLowerCase().includes(q);
          const compMatch = p.chiefComplaints.toLowerCase().includes(q);
          if (!nameMatch && !phoneMatch && !noMatch && !diagMatch && !compMatch) {
            return false;
          }
        }

        // Gender Filter
        if (genderFilter !== "all" && p.gender !== genderFilter) {
          return false;
        }

        // Follow-up Filter
        if (followUpFilter === "scheduled") {
          if (!p.nextFollowUpDate || p.nextFollowUpDate < todayStr) return false;
        } else if (followUpFilter === "overdue") {
          if (!p.nextFollowUpDate || p.nextFollowUpDate >= todayStr) return false;
        } else if (followUpFilter === "none") {
          if (p.nextFollowUpDate) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "newest") {
          const visitDiff =
            new Date(b.visitDate || b.createdAt).getTime() -
            new Date(a.visitDate || a.createdAt).getTime();
          if (visitDiff !== 0) return visitDiff;
          const createdDiff =
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime();
          if (createdDiff !== 0) return createdDiff;
          return (b.patientNo || "").localeCompare(a.patientNo || "");
        }
        if (sortBy === "oldest") {
          const visitDiff =
            new Date(a.visitDate || a.createdAt).getTime() -
            new Date(b.visitDate || b.createdAt).getTime();
          if (visitDiff !== 0) return visitDiff;
          const createdDiff =
            new Date(a.createdAt || 0).getTime() -
            new Date(b.createdAt || 0).getTime();
          if (createdDiff !== 0) return createdDiff;
          return (a.patientNo || "").localeCompare(b.patientNo || "");
        }
        if (sortBy === "name_asc") {
          return a.fullName.localeCompare(b.fullName);
        }
        if (sortBy === "revisits") {
          return (b.visitHistory?.length || b.totalVisits || 1) - (a.visitHistory?.length || a.totalVisits || 1);
        }
        return 0;
      });
  }, [patients, searchQuery, genderFilter, followUpFilter, sortBy]);

  // Form Submission (Create / Edit / Revisit)
  async function handleFormSubmit(formData: PatientFormData) {
    if (formMode === "create") {
      const { patient } = await createPatient(formData);
      setPatients((prev) => [patient, ...prev]);
      if (activeBookingRef) {
        const confirmed = await handleBookingStatus(activeBookingRef, "confirmed");
        setActiveBookingRef(null);
        if (!confirmed) {
          setDashboardError(
            "Patient record was saved, but the incoming booking could not be marked Done automatically. Please mark it Done manually."
          );
        }
      }
    } else if (formMode === "edit" && selectedPatient) {
      const { patient } = await updatePatient(selectedPatient.id, {
        ...formData,
      });
      setPatients((prev) =>
        prev.map((p) => (p.id === selectedPatient.id ? { ...p, ...patient } : p))
      );
    } else if (formMode === "revisit" && selectedPatient) {
      const { patient } = await updatePatient(selectedPatient.id, {
        ...formData,
        isRevisit: true,
      });
      setPatients((prev) =>
        prev.map((p) => (p.id === selectedPatient.id ? { ...p, ...patient } : p))
      );
    }
    // Refresh to ensure full synchronization
    loadPatients(false);
  }

  // Delete Action
  async function handleDeleteConfirm(patientId: string) {
    await deletePatient(patientId);
    setPatients((prev) => prev.filter((p) => p.id !== patientId));
  }

  // Export to CSV Functionality (fetches audited full dataset, neutralizes CWE-1236 formulas)
  async function exportToCSV() {
    if (patients.length === 0) return;

    let exportRowsRaw: Array<Record<string, unknown>> = [];
    try {
      exportRowsRaw = await fetchFullPatientsForExport();
    } catch (err) {
      console.error("Failed to export patient CSV:", err);
      return;
    }
    if (exportRowsRaw.length === 0) return;

    const escapeCsvCell = (val: unknown): string => {
      let str = String(val ?? "");
      if (/^[=+\-@\t\r]/.test(str.trimStart())) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      "Patient No",
      "Full Name",
      "Age",
      "Gender",
      "Phone",
      "Email",
      "Address",
      "Visit Date",
      "Chief Complaints",
      "Diagnosis",
      "Prescription",
      "Next Follow-up",
      "Total Visits",
    ];

    const rows = exportRowsRaw.map((p) =>
      [
        p.patientNo,
        p.fullName,
        p.age || "",
        p.gender,
        p.phone,
        p.email || "",
        p.address || "",
        p.visitDate,
        p.chiefComplaints,
        p.diagnosis,
        p.prescription,
        p.nextFollowUpDate || "",
        p.totalVisits || 1,
      ].map(escapeCsvCell)
    );

    const csvBody = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvBody], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `SheetalClinic_Patients_${getLocalDateISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Helpers for follow-up status badges
  function getFollowUpBadge(dateStr?: string) {
    if (!dateStr) {
      return (
        <span className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
          None
        </span>
      );
    }
    const today = getLocalDateISO();
    const isOverdue = dateStr < today;
    const isToday = dateStr === today;

    if (isToday) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
          Due Today
        </span>
      );
    }
    if (isOverdue) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-800">
          Overdue ({dateStr})
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
        {dateStr}
      </span>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <AdminHeader
        isFirestoreLive={isFirestoreLive}
        onOpenFirebaseModal={() => setIsFirebaseModalOpen(true)}
        onRefresh={() => loadPatients(false)}
        isRefreshing={isRefreshing}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-7 sm:py-9 space-y-6 sm:space-y-7">
        {/* Error Banner */}
        {dashboardError && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            <span>{dashboardError}</span>
            <button
              type="button"
              onClick={() => setDashboardError(null)}
              aria-label="Dismiss error"
              className="p-1 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* KPI Stats Strip */}
        <PatientStats patients={patients} />

        {/* Bookings Fetch Error Banner */}
        {bookingsError && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-200">
            <span>{bookingsError}</span>
            <button
              type="button"
              onClick={() => loadPatients(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-900 dark:bg-amber-400 text-white dark:text-[#08170F] font-semibold hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Workspace Section Switcher: Patients vs Consultation Bookings */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Clinical workspace view"
            className="inline-flex items-center gap-1 rounded-2xl border border-[#E8E1D5] dark:border-white/10 p-1 bg-white/90 dark:bg-[#0D1411]/90"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "patients"}
              onClick={() => setActiveTab("patients")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "patients"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-xs"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
              }`}
            >
              Patients ({patients.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "bookings"}
              onClick={() => setActiveTab("bookings")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "bookings"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-xs"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
              }`}
            >
              <span>Bookings ({bookings.length})</span>
              {pendingBookings.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold tabular-nums bg-[#C5A059] text-[#08170F]">
                  {pendingBookings.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Incoming Zero-PHI Booking Requests Inbox (shown on Patients tab when pending requests exist) */}
        {activeTab === "patients" && pendingBookings.length > 0 && (
          <section className="p-5 sm:p-6 rounded-3xl border border-[#C5A059]/40 bg-white/95 dark:bg-[#0D1411]/95 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#967531] dark:text-[#E5C583]">
                <Bell className="w-4 h-4 text-[#C5A059]" aria-hidden="true" />
                <span>Incoming Consultation Requests ({pendingBookings.length})</span>
              </div>
              <span className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                Encrypted queue from public booking form
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {pendingBookings.map((b) => (
                <div
                  key={b.referenceId}
                  className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5]/80 dark:bg-[#070908] flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0E7C7B] dark:text-[#2DD4BF]">
                        {b.referenceId}
                      </span>
                      <span className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7]">
                        {b.slot}
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-[#14221B] dark:text-[#FAF8F5]">
                      {b.name}
                    </p>
                    <p className="text-[#5C6B62] dark:text-[#A3ACA7]">
                      <a href={`tel:${b.phone}`} className="hover:underline font-medium">
                        {b.phone}
                      </a>{" "}
                      • {b.concernLabel}
                    </p>
                    {b.notes && (
                      <p className="text-[11px] text-[#4D5C53] dark:text-[#B8C2BC] line-clamp-2 italic">
                        &ldquo;{b.notes}&rdquo;
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#E8E1D5]/80 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => handleConvertBookingToPatient(b)}
                      className="flex-1 h-8 px-3 rounded-xl bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                    >
                      Register Patient
                    </button>
                    <button
                      type="button"
                      disabled={updatingBookingId === b.referenceId}
                      onClick={() => handleBookingStatus(b.referenceId, "confirmed")}
                      title="Mark confirmed"
                      className="h-8 px-2.5 rounded-xl border border-[#0E7C7B]/35 text-[#0E7C7B] dark:text-[#2DD4BF] hover:bg-[#0E7C7B]/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {updatingBookingId === b.referenceId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Done</span>
                    </button>
                    <button
                      type="button"
                      disabled={updatingBookingId === b.referenceId}
                      onClick={() => handleBookingStatus(b.referenceId, "archived")}
                      title="Dismiss request"
                      className="h-8 w-8 rounded-xl border border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] hover:text-red-500 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Full Bookings Management View */}
        {activeTab === "bookings" && (
          <section className="p-5 sm:p-6 rounded-3xl border border-[#E8E1D5]/90 dark:border-white/10 bg-white/95 dark:bg-[#0D1411]/95 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-base font-bold text-[#14221B] dark:text-[#FAF8F5]">
                  Consultation Bookings Management
                </h2>
                <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  Filter, search, convert to patient chart, confirm, or archive requests.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#C5A059]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={bookingSearchQuery}
                    onChange={(e) => setBookingSearchQuery(e.target.value)}
                    placeholder="Search bookings by name, phone, ref..."
                    className="h-9 pl-9 pr-3 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] text-xs text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]/60"
                  />
                </div>
                <div
                  role="group"
                  aria-label="Booking status filter"
                  className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/10 p-1 bg-[#FAF8F5] dark:bg-[#070908]"
                >
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "pending", label: "Pending" },
                      { id: "confirmed", label: "Confirmed" },
                      { id: "archived", label: "Archived" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setBookingStatusFilter(st.id)}
                      aria-pressed={bookingStatusFilter === st.id}
                      className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        bookingStatusFilter === st.id
                          ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] font-semibold"
                          : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#5C6B62] dark:text-[#A3ACA7] border border-dashed border-[#E8E1D5] dark:border-white/10 rounded-2xl">
                No consultation bookings match the active filter.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {filteredBookings.map((b) => (
                  <div
                    key={b.referenceId}
                    className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5]/80 dark:bg-[#070908] flex flex-col justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#0E7C7B] dark:text-[#2DD4BF]">
                          {b.referenceId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            b.status === "confirmed"
                              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                              : b.status === "archived"
                                ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                                : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-[#14221B] dark:text-[#FAF8F5]">
                        {b.name}
                      </p>
                      <p className="text-[#5C6B62] dark:text-[#A3ACA7]">
                        <a href={`tel:${b.phone}`} className="hover:underline font-medium">
                          {b.phone}
                        </a>{" "}
                        • {b.concernLabel} • {b.slot}
                      </p>
                      {b.notes && (
                        <p className="text-[11px] text-[#4D5C53] dark:text-[#B8C2BC] line-clamp-2 italic">
                          &ldquo;{b.notes}&rdquo;
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-[#E8E1D5]/80 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => handleConvertBookingToPatient(b)}
                        className="flex-1 h-8 px-3 rounded-xl bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                      >
                        Register Patient
                      </button>
                      {b.status !== "confirmed" && (
                        <button
                          type="button"
                          disabled={updatingBookingId === b.referenceId}
                          onClick={() => handleBookingStatus(b.referenceId, "confirmed")}
                          className="h-8 px-2.5 rounded-xl border border-[#0E7C7B]/35 text-[#0E7C7B] dark:text-[#2DD4BF] hover:bg-[#0E7C7B]/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm</span>
                        </button>
                      )}
                      {b.status !== "archived" && (
                        <button
                          type="button"
                          disabled={updatingBookingId === b.referenceId}
                          onClick={() => handleBookingStatus(b.referenceId, "archived")}
                          title="Archive request"
                          className="h-8 px-2.5 rounded-xl border border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] hover:text-red-500 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Action & Filter Bar */}
        {activeTab === "patients" && (
        <>
        <div className="p-5 sm:p-6 rounded-3xl border border-[#E8E1D5]/90 dark:border-white/10 bg-white/90 dark:bg-[#0D1411]/90 backdrop-blur-xl shadow-[0_8px_28px_-16px_rgba(20,34,27,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3.5">
            {/* Search Input */}
            <div className="relative flex-1 max-w-xl">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C5A059]" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, phone, diagnosis, symptoms, or ID..."
                className="w-full h-11 pl-10 pr-9 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] text-xs sm:text-sm text-[#14221B] dark:text-[#FAF8F5] placeholder-[#6B766F]/75 focus:outline-none focus:ring-2 focus:ring-[#C5A059]/60 focus:border-[#C5A059] transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Buttons: Export & New Patient */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={exportToCSV}
                disabled={patients.length === 0}
                className="h-11 flex items-center gap-2 px-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/[0.04] text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:border-[#C5A059]/45 hover:bg-[#FAF8F5] dark:hover:bg-white/[0.08] transition-all cursor-pointer disabled:opacity-40"
                title="Export patient records to CSV/Excel format"
              >
                <Download className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" aria-hidden="true" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedPatient(null);
                  setFormMode("create");
                  setIsFormOpen(true);
                }}
                className="h-11 flex items-center gap-2 px-5 rounded-2xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-xs sm:text-sm font-semibold shadow-[0_6px_18px_-6px_rgba(13,40,32,0.45)] hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New Patient</span>
              </button>
            </div>
          </div>

          {/* Tactile Filter Chips & Sort Row */}
          <div className="flex flex-wrap items-center justify-between gap-3.5 pt-4 border-t border-[#E8E1D5]/80 dark:border-white/10 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
              <span className="text-[#6B766F] dark:text-[#A3ACA7] font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#C5A059]" aria-hidden="true" />
                <span>Filter</span>
              </span>

              {/* Demographic Pills */}
              <div
                role="group"
                aria-label="Demographic filter"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 p-1 bg-[#FAF8F5] dark:bg-[#070908]"
              >
                {[
                  { id: "all", label: "All" },
                  { id: "Female", label: "Female" },
                  { id: "Male", label: "Male" },
                  { id: "Child", label: "Pediatric" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGenderFilter(opt.id)}
                    aria-pressed={genderFilter === opt.id}
                    className={`min-h-7 px-3 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                      genderFilter === opt.id
                        ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] font-semibold shadow-xs"
                        : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Follow-up Pills */}
              <div
                role="group"
                aria-label="Follow-up status filter"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 p-1 bg-[#FAF8F5] dark:bg-[#070908]"
              >
                {[
                  { id: "all", label: "All Follow-ups", count: 0 },
                  { id: "scheduled", label: "Upcoming", count: unreadUpcomingCount },
                  { id: "overdue", label: "Overdue", count: unreadOverdueCount },
                  { id: "none", label: "Unscheduled", count: 0 },
                ].map((opt) => {
                  const isActive = followUpFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleFollowUpFilterSelect(opt.id)}
                      aria-pressed={isActive}
                      className={`min-h-7 px-3 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                        isActive
                          ? "bg-[#0E7C7B] text-white font-semibold shadow-xs"
                          : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {opt.count > 0 && (
                        <span
                          className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                            isActive
                              ? "bg-white/25 text-white"
                              : opt.id === "overdue"
                                ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300"
                                : "bg-[#0E7C7B]/15 text-[#0E7C7B] dark:text-[#2DD4BF]"
                          }`}
                        >
                          {opt.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2.5">
              <label htmlFor="admin-sort-select" className="text-[#6B766F] dark:text-[#A3ACA7] text-[11px] font-medium">
                Sort by:
              </label>
              <select
                id="admin-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-1 focus:ring-[#C5A059] cursor-pointer"
              >
                <option value="newest">Newest Visit Date</option>
                <option value="oldest">Oldest Visit Date</option>
                <option value="name_asc">Patient Name (A-Z)</option>
                <option value="revisits">Highest Revisit Count</option>
              </select>
            </div>
          </div>
        </div>

        {/* Patient Table Section */}
        <div className="rounded-3xl border border-[#E8E1D5]/90 dark:border-white/10 bg-white/95 dark:bg-[#0D1411]/95 backdrop-blur-xl shadow-[0_8px_28px_-16px_rgba(20,34,27,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E8E1D5]/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]/65 dark:bg-[#090D0B]/70">
            <div className="flex items-center gap-2.5">
              <h2 className="font-serif text-base font-bold text-[#14221B] dark:text-[#FAF8F5]">
                Consultation Log
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[#0D2820]/6 dark:bg-white/10 text-[#5C6B62] dark:text-[#A3ACA7]">
                {filteredPatients.length} {filteredPatients.length === 1 ? "case" : "cases"}
              </span>
            </div>
          </div>
          {isLoading ? (
            <div className="p-16 text-center space-y-3">
              <RefreshCw className="w-7 h-7 text-[#C5A059] animate-spin mx-auto" />
              <p className="text-xs font-medium text-[#5C6B62] dark:text-[#A3ACA7]">
                Retrieving clinical patient database from Firestore...
              </p>
            </div>
          ) : filteredPatients.length === 0 ? (
            <div className="relative py-16 px-6 text-center overflow-hidden">
              {searchQuery.trim() || genderFilter !== "all" || followUpFilter !== "all" ? (
                <>
                  <div className="relative mx-auto w-14 h-14 rounded-2xl bg-[#C5A059]/12 border border-[#C5A059]/30 flex items-center justify-center mb-4">
                    <Stethoscope className="w-6 h-6 text-[#C5A059]" aria-hidden="true" />
                  </div>
                  <h3 className="font-serif font-bold text-lg text-[#14221B] dark:text-[#FAF8F5]">
                    No Matching Cases Found
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C6B62] dark:text-[#A3ACA7] max-w-md mx-auto mt-1.5 leading-relaxed">
                    No matching patients found for the active filters. Reset filters to view all records.
                  </p>
                  <div className="mt-5 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setGenderFilter("all");
                        setFollowUpFilter("all");
                      }}
                      className="h-9 px-4 rounded-full border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5 text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:border-[#C5A059]/50 transition-all cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Minimal botanical clipboard illustration */}
                  <div className="mx-auto mb-5 flex items-center justify-center">
                    <svg
                      viewBox="0 0 120 100"
                      fill="none"
                      aria-hidden="true"
                      className="w-28 h-24 text-[#5F6F65] dark:text-[#9EB3A8]"
                    >
                      {/* Subtle gold sparkles */}
                      <path
                        d="M93 20l1.2 3.2L97.4 24.4l-3.2 1.2L93 28.8l-1.2-3.2-3.2-1.2 3.2-1.2L93 20Z"
                        fill="#C5A059"
                        fillOpacity="0.45"
                      />
                      <circle cx="29" cy="24" r="1.5" fill="#C5A059" fillOpacity="0.35" />

                      {/* Left botanical sprig */}
                      <path
                        d="M36 78C26 67 23 55 24 41"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path d="M24 44c-5-2-8-6-7-10 4 0 8 4 7 10Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M24 53c-6-1-10-4-10-8 4-1 9 2 10 8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M25 63c-6 0-10-3-11-7 4-1 9 1 11 7Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M28 71c-5 2-9 1-12-2 3-3 8-2 12 2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M25 50c4-4 7-6 10-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      <path d="M27 60c3-4 6-6 9-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />

                      {/* Right botanical sprig */}
                      <path
                        d="M84 78C94 67 97 55 96 41"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path d="M96 44c5-2 8-6 7-10-4 0-8 4-7 10Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M96 53c6-1 10-4 10-8-4-1-9 2-10 8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M95 63c6 0 10-3 11-7-4-1-9 1-11 7Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M92 71c5 2 9 1 12-2-3-3-8-2-12 2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M95 50c-4-4-7-6-10-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      <path d="M93 60c-3-4-6-6-9-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />

                      {/* Clipboard outer board */}
                      <rect
                        x="39"
                        y="18"
                        width="42"
                        height="64"
                        rx="5"
                        className="fill-[#F2EFE8] dark:fill-[#1A2420]"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      {/* Paper sheet with folded corner */}
                      <path
                        d="M44 25h32v44l-9 9H44V25Z"
                        className="fill-white dark:fill-[#0F1714]"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M67 78v-9h9"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      {/* Top clip */}
                      <path
                        d="M52 18v-2.5a3.5 3.5 0 0 1 3.5-3.5h9a3.5 3.5 0 0 1 3.5 3.5V18"
                        className="fill-[#F2EFE8] dark:fill-[#1A2420]"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      <rect
                        x="50"
                        y="16"
                        width="20"
                        height="7"
                        rx="2"
                        className="fill-[#F2EFE8] dark:fill-[#1A2420]"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      />
                      <circle cx="60" cy="14" r="1.4" fill="currentColor" />

                      {/* Medical cross */}
                      <path
                        d="M58 31h4v5h5v4h-5v5h-4v-5h-5v-4h5v-5Z"
                        className="fill-[#E9E4D9] dark:fill-[#2DD4BF]/20"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />

                      {/* Note lines */}
                      <path
                        d="M51 54h18M51 60h14M51 66h10"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <h3 className="font-sans font-semibold text-lg sm:text-xl text-[#14221B] dark:text-[#FAF8F5] tracking-tight">
                    Your consultation log is empty
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C6B62] dark:text-[#A3ACA7] max-w-md mx-auto mt-1.5 leading-relaxed">
                    Add your first patient record or import clinical notes to begin.
                  </p>
                  <div className="mt-6 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPatient(null);
                        setFormMode("create");
                        setIsFormOpen(true);
                      }}
                      className="h-11 inline-flex items-center gap-2 px-6 rounded-full border border-[#DED7C9] dark:border-white/20 bg-white dark:bg-[#141E1A] text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] shadow-[0_2px_8px_rgba(20,34,27,0.05)] hover:border-[#0E7C7B]/50 dark:hover:border-[#E5C583]/60 hover:bg-[#FAF8F5] dark:hover:bg-[#1B2823] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Add First Patient</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E8E1D5]/80 dark:border-white/10 bg-[#FAF8F5]/90 dark:bg-[#090D0B] text-[#6B766F] dark:text-[#A3ACA7] font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-4 px-5">Patient Info</th>
                    <th className="py-4 px-5">Contact</th>
                    <th className="py-4 px-5 hidden md:table-cell">Complaints & Diagnosis</th>
                    <th className="py-4 px-5 hidden lg:table-cell">Prescription (Rx)</th>
                    <th className="py-4 px-5">Visit / Consultations</th>
                    <th className="py-4 px-5">Follow-up</th>
                    <th className="py-4 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E1D5]/60 dark:divide-white/5">
                  {filteredPatients.map((patient) => {
                    const totalVisits =
                      patient.visitHistory?.length || patient.totalVisits || 1;
                    const hasPhone =
                      Boolean(patient.phone) &&
                      patient.phone.toLowerCase() !== "not provided";

                    return (
                      <tr
                        key={patient.id}
                        className="hover:bg-[#FAF8F5]/85 dark:hover:bg-white/[0.025] transition-colors group"
                      >
                        {/* Patient Info */}
                        <td className="py-5 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-[#0D2820]/8 dark:bg-[#C5A059]/15 flex items-center justify-center font-serif font-bold text-sm text-[#14221B] dark:text-[#FAF8F5] shrink-0 border border-[#C5A059]/25">
                              {patient.fullName.charAt(0)}
                            </div>
                            <div className="space-y-0.5">
                              <button
                                type="button"
                                onClick={() => openPatientDetail(patient)}
                                className="font-bold text-sm text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] dark:hover:text-[#E5C583] transition-colors text-left block cursor-pointer"
                              >
                                {patient.fullName}
                              </button>
                              <div className="flex items-center gap-1.5 text-[11px] text-[#6B766F] dark:text-[#A3ACA7] font-mono">
                                <span>{patient.patientNo}</span>
                                <span>•</span>
                                <span>{patient.gender}</span>
                                {patient.age ? <span>• {patient.age}y</span> : null}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Contact */}
                        <td className="py-5 px-5">
                          {hasPhone ? (
                            <a
                              href={`tel:${patient.phone}`}
                              className="font-medium text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] flex items-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5 text-[#0E7C7B] shrink-0" />
                              <span>{patient.phone}</span>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[#8A948E] dark:text-[#7B8580]">
                              <Phone className="w-3.5 h-3.5 opacity-60 shrink-0" />
                              <span>Not Provided</span>
                            </span>
                          )}
                          {patient.address && (
                            <p className="text-[11px] text-[#6B766F] dark:text-[#A3ACA7] truncate max-w-[160px] mt-1">
                              {patient.address}
                            </p>
                          )}
                        </td>

                        {/* Complaints & Diagnosis */}
                        <td className="py-5 px-5 hidden md:table-cell max-w-xs">
                          <div className="space-y-1">
                            <p className="font-semibold text-[#14221B] dark:text-[#FAF8F5] truncate text-xs" title={patient.diagnosis}>
                              {patient.diagnosis}
                            </p>
                            <p
                              className="text-[11px] text-[#6B766F] dark:text-[#A3ACA7] line-clamp-1"
                              title={patient.chiefComplaints}
                            >
                              {patient.chiefComplaints}
                            </p>
                            {(patient.hasHandwrittenNote ||
                              patient.handwrittenNote ||
                              patient.handwrittenStrokes ||
                              (patient.extraFreeformNotes &&
                                Object.values(patient.extraFreeformNotes).some(Boolean))) && (
                              <span className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#C5A059]/12 text-[#8C6A28] dark:text-[#E5C583] border border-[#C5A059]/25">
                                <PenTool className="w-2.5 h-2.5" aria-hidden="true" />
                                <span>
                                  Notepad
                                  {patient.notePageCount && patient.notePageCount > 1
                                    ? ` (${patient.notePageCount}p)`
                                    : ""}
                                </span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Prescription */}
                        <td className="py-5 px-5 hidden lg:table-cell max-w-[200px]">
                          {!isPlaceholderPrescription(patient.prescription) ? (
                            <p
                              className="font-mono text-[11px] font-semibold text-[#967531] dark:text-[#E5C583] truncate"
                              title={patient.prescription}
                            >
                              {patient.prescription}
                            </p>
                          ) : patient.hasHandwrittenNote ||
                            patient.handwrittenNote ||
                            patient.handwrittenStrokes ||
                            patient.noteHistory?.some((n) => n.handwrittenNote) ? (
                            <button
                              type="button"
                              onClick={() => openPatientDetail(patient)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E7C7B]/10 hover:bg-[#0E7C7B]/18 text-[#0E7C7B] dark:text-[#2DD4BF] border border-[#0E7C7B]/25 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <PenTool className="w-3 h-3" aria-hidden="true" />
                              <span>View Note</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#5C6B62]/60 dark:text-[#A3ACA7]/60">
                              —
                            </span>
                          )}
                        </td>

                        {/* Visit Date & Revisit Count */}
                        <td className="py-5 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#6B766F]" />
                            <span className="text-xs font-medium tabular-nums text-[#14221B] dark:text-[#FAF8F5]">
                              {patient.visitDate}
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#0D2820]/5 dark:bg-white/10 text-[#5C6B62] dark:text-[#A3ACA7]">
                              {totalVisits} {totalVisits === 1 ? "visit" : "visits"}
                            </span>
                          </div>
                        </td>

                        {/* Follow-up */}
                        <td className="py-5 px-5 whitespace-nowrap">
                          {getFollowUpBadge(patient.nextFollowUpDate)}
                        </td>

                        {/* Actions */}
                        <td className="py-5 px-5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* View Patient File */}
                            <button
                              type="button"
                              onClick={() => openPatientDetail(patient)}
                              className="p-2 rounded-xl text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] hover:bg-black/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
                              title="View Complete Medical Chart"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {/* Record Revisit */}
                            <button
                              type="button"
                              disabled={loadingFormPatientId === patient.id}
                              onClick={() => openPatientFormWithFullData(patient, "revisit")}
                              className="p-2 rounded-xl text-[#0E7C7B] hover:bg-[#0E7C7B]/10 transition-colors cursor-pointer disabled:opacity-50"
                              title="Record Revisit Consultation"
                            >
                              {loadingFormPatientId === patient.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <PlusCircle className="w-4 h-4" />
                              )}
                            </button>

                            {/* Edit */}
                            <button
                              type="button"
                              disabled={loadingFormPatientId === patient.id}
                              onClick={() => openPatientFormWithFullData(patient, "edit")}
                              className="p-2 rounded-xl text-[#9A7833] dark:text-[#C5A059] hover:bg-[#C5A059]/12 transition-colors cursor-pointer disabled:opacity-50"
                              title="Edit Patient Details"
                            >
                              {loadingFormPatientId === patient.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Edit className="w-4 h-4" />
                              )}
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatient(patient);
                                setIsDeleteOpen(true);
                              }}
                              className="p-2 rounded-xl text-[#9C5C5C] dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                              title="Delete Patient Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Summary Strip */}
        <div className="mt-4 px-1 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
          <span className="font-medium">
            Showing <span className="text-[#14221B] dark:text-[#FAF8F5] tabular-nums">{filteredPatients.length}</span> of{" "}
            <span className="text-[#14221B] dark:text-[#FAF8F5] tabular-nums">{patients.length}</span> total patient records
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isFirestoreLive ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            {isFirestoreLive
              ? "Firestore Cloud Sync Active • Free Spark Tier"
              : "Local JSON Storage Active • Firestore Standby"}
          </span>
        </div>
        </>
        )}
      </main>

      {/* MODALS */}
      {/* 1. Patient Form Modal (Create, Edit, Revisit) */}
      {isFormOpen && (
        <PatientFormModal
          isOpen={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setActiveBookingRef(null);
          }}
          onSubmit={handleFormSubmit}
          initialData={selectedPatient}
          mode={formMode}
        />
      )}

      {/* 2. Patient Detail Modal (Full Medical File & Timeline) */}
      {isDetailOpen && (
        <PatientDetailModal
          isOpen={isDetailOpen}
          onClose={() => {
            setIsDetailOpen(false);
            setIsDetailLoading(false);
          }}
          patient={selectedPatient}
          isLoadingDetails={isDetailLoading}
          onEdit={(p) => {
            setIsDetailOpen(false);
            openPatientFormWithFullData(p, "edit");
          }}
          onDelete={(p) => {
            setSelectedPatient(p);
            setIsDeleteOpen(true);
          }}
          onAddRevisit={(p) => {
            setIsDetailOpen(false);
            openPatientFormWithFullData(p, "revisit");
          }}
        />
      )}

      {/* 3. Delete Confirmation Modal */}
      {isDeleteOpen && (
        <DeleteConfirmModal
          isOpen={isDeleteOpen}
          onClose={() => setIsDeleteOpen(false)}
          onConfirm={handleDeleteConfirm}
          patient={selectedPatient}
        />
      )}

      {/* 4. Firebase Spark Plan & Status Modal */}
      {isFirebaseModalOpen && (
        <FirebaseStatusModal
          isOpen={isFirebaseModalOpen}
          onClose={() => setIsFirebaseModalOpen(false)}
          patients={patients}
          onSyncComplete={() => loadPatients(false)}
          isFirestoreLive={isFirestoreLive}
          firestoreError={firestoreError}
          onRetry={() => loadPatients(true)}
        />
      )}
    </div>
  );
}
