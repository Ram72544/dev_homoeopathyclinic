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
} from "lucide-react";
import { PatientRecord, PatientFormData } from "@/lib/patient-types";
import {
  getPatients,
  createPatient,
  updatePatient,
  deletePatient,
} from "@/lib/patient-service";
import { AdminHeader } from "@/components/admin/admin-header";
import { PatientStats } from "@/components/admin/patient-stats";
import { PatientFormModal } from "@/components/admin/patient-form-modal";
import { PatientDetailModal } from "@/components/admin/patient-detail-modal";
import { DeleteConfirmModal } from "@/components/admin/delete-confirm-modal";
import { FirebaseStatusModal } from "@/components/admin/firebase-status-modal";

export default function AdminDashboardPage() {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFirestoreLive, setIsFirestoreLive] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState<string>("all");
  const [followUpFilter, setFollowUpFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("newest");

  // Modals State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit" | "revisit">("create");
  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(null);

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);

  // Load Patients
  async function loadPatients(showSpinner = true) {
    if (showSpinner) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      const result = await getPatients();
      setPatients(result.patients);
      setIsFirestoreLive(result.source === "firestore");
      setFirestoreError(result.firestoreError || null);
    } catch (err) {
      console.error("Failed to load patient records:", err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const result = await getPatients();
        if (!ignore) {
          setPatients(result.patients);
          setIsFirestoreLive(result.source === "firestore");
          setFirestoreError(result.firestoreError || null);
          setIsLoading(false);
        }
      } catch (err) {
        if (!ignore) {
          console.error("Failed to load patient records:", err);
          setIsLoading(false);
        }
      }
    }
    init();
    return () => {
      ignore = true;
    };
  }, []);

  // Filtered & Sorted Patients
  const filteredPatients = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const todayStr = new Date().toISOString().slice(0, 10);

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
          return new Date(b.visitDate || b.createdAt).getTime() - new Date(a.visitDate || a.createdAt).getTime();
        }
        if (sortBy === "oldest") {
          return new Date(a.visitDate || a.createdAt).getTime() - new Date(b.visitDate || b.createdAt).getTime();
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

  // Export to CSV Functionality
  function exportToCSV() {
    if (patients.length === 0) return;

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

    const rows = patients.map((p) => [
      `"${p.patientNo}"`,
      `"${p.fullName.replace(/"/g, '""')}"`,
      `"${p.age || ""}"`,
      `"${p.gender}"`,
      `"${p.phone}"`,
      `"${p.email || ""}"`,
      `"${(p.address || "").replace(/"/g, '""')}"`,
      `"${p.visitDate}"`,
      `"${p.chiefComplaints.replace(/"/g, '""')}"`,
      `"${p.diagnosis.replace(/"/g, '""')}"`,
      `"${p.prescription.replace(/"/g, '""')}"`,
      `"${p.nextFollowUpDate || ""}"`,
      `"${p.totalVisits || p.visitHistory?.length || 1}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `SheetalClinic_Patients_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
    const today = new Date().toISOString().slice(0, 10);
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
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* KPI Stats Strip */}
        <PatientStats patients={patients} />

        {/* Action & Filter Bar */}
        <div className="p-4 sm:p-5 rounded-3xl border border-[#E8E1D5] dark:border-white/10 bg-white/85 dark:bg-[#0D1411]/85 backdrop-blur-xl shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] mb-6 space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C5A059]" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, phone, diagnosis, symptoms, or ID..."
                className="w-full h-10 pl-10 pr-9 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] text-xs sm:text-sm text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/70 focus:outline-none focus:ring-2 focus:ring-[#C5A059]/70 focus:border-[#C5A059] transition-all"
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
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={exportToCSV}
                disabled={patients.length === 0}
                className="h-10 flex items-center gap-1.5 px-3.5 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/[0.04] text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:border-[#C5A059]/40 hover:bg-black/5 dark:hover:bg-white/[0.08] transition-all cursor-pointer shadow-xs disabled:opacity-40"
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
                className="h-10 flex items-center gap-2 px-4 sm:px-5 rounded-2xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-xs sm:text-sm font-semibold shadow-[0_6px_20px_-6px_rgba(197,160,89,0.5)] hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New Patient</span>
              </button>
            </div>
          </div>

          {/* Tactile Filter Chips & Sort Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-[#E8E1D5]/80 dark:border-white/10 text-xs">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <span className="text-[#5C6B62] dark:text-[#A3ACA7] font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                <Filter className="w-3 h-3 text-[#C5A059]" aria-hidden="true" />
                <span>Filter</span>
              </span>

              {/* Demographic Pills */}
              <div
                role="group"
                aria-label="Demographic filter"
                className="inline-flex flex-wrap items-center rounded-xl border border-[#E8E1D5] dark:border-white/10 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]"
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
                    className={`min-h-7 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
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
                className="inline-flex flex-wrap items-center rounded-xl border border-[#E8E1D5] dark:border-white/10 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]"
              >
                {[
                  { id: "all", label: "All Follow-ups" },
                  { id: "scheduled", label: "Upcoming" },
                  { id: "overdue", label: "Overdue" },
                  { id: "none", label: "None" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFollowUpFilter(opt.id)}
                    aria-pressed={followUpFilter === opt.id}
                    className={`min-h-7 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                      followUpFilter === opt.id
                        ? "bg-[#0E7C7B] text-white font-semibold shadow-xs"
                        : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2">
              <label htmlFor="admin-sort-select" className="text-[#5C6B62] dark:text-[#A3ACA7] text-[11px] font-medium">
                Sort:
              </label>
              <select
                id="admin-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-8 px-2.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-1 focus:ring-[#C5A059] cursor-pointer"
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
        <div className="rounded-3xl border border-[#E8E1D5] dark:border-white/10 bg-white/90 dark:bg-[#0D1411]/90 backdrop-blur-xl shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden">
          {isLoading ? (
            <div className="p-16 text-center space-y-3">
              <RefreshCw className="w-7 h-7 text-[#C5A059] animate-spin mx-auto" />
              <p className="text-xs font-medium text-[#5C6B62] dark:text-[#A3ACA7]">
                Retrieving clinical patient database from Firestore...
              </p>
            </div>
          ) : filteredPatients.length === 0 ? (
            <div className="relative py-16 px-6 text-center overflow-hidden">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(197,160,89,0.07),transparent_60%)]" aria-hidden="true" />
              <div className="relative mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-[#C5A059]/20 to-[#0E7C7B]/15 border border-[#C5A059]/35 flex items-center justify-center mb-4 shadow-sm">
                <Stethoscope className="w-7 h-7 text-[#C5A059]" aria-hidden="true" />
              </div>
              <h3 className="font-serif font-bold text-lg text-[#14221B] dark:text-[#FAF8F5]">
                {searchQuery || genderFilter !== "all" || followUpFilter !== "all"
                  ? "No Matching Cases Found"
                  : "Ready for Today\u2019s Consultations"}
              </h3>
              <p className="text-xs sm:text-sm text-[#5C6B62] dark:text-[#A3ACA7] max-w-md mx-auto mt-1.5 leading-relaxed">
                {searchQuery || genderFilter !== "all" || followUpFilter !== "all"
                  ? "No matching patients found for the active filters. Reset filters to view all records."
                  : "Your clinical repository is ready. Start by registering a patient with the Manual Form or freeform Notepad."}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                {searchQuery || genderFilter !== "all" || followUpFilter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setGenderFilter("all");
                      setFollowUpFilter("all");
                    }}
                    className="h-9 px-4 rounded-xl border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-white/5 text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:border-[#C5A059]/50 transition-all cursor-pointer"
                  >
                    Reset Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPatient(null);
                      setFormMode("create");
                      setIsFormOpen(true);
                    }}
                    className="h-10 inline-flex items-center gap-2 px-5 rounded-2xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-xs sm:text-sm font-semibold shadow-md hover:opacity-95 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Register First Patient</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] text-[#5C6B62] dark:text-[#A3ACA7] font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4">Patient Info</th>
                    <th className="py-3.5 px-4">Contact</th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Complaints & Diagnosis</th>
                    <th className="py-3.5 px-4 hidden lg:table-cell">Prescription (Rx)</th>
                    <th className="py-3.5 px-4">Visit / Consultations</th>
                    <th className="py-3.5 px-4">Follow-up</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E1D5]/60 dark:divide-white/5">
                  {filteredPatients.map((patient) => {
                    const totalVisits =
                      patient.visitHistory?.length || patient.totalVisits || 1;

                    return (
                      <tr
                        key={patient.id}
                        className="hover:bg-[#FAF8F5]/80 dark:hover:bg-white/[0.02] transition-colors group"
                      >
                        {/* Patient Info */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-[#0D2820]/10 dark:bg-[#C5A059]/15 flex items-center justify-center font-serif font-bold text-xs text-[#14221B] dark:text-[#FAF8F5] shrink-0 border border-[#C5A059]/20">
                              {patient.fullName.charAt(0)}
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPatient(patient);
                                  setIsDetailOpen(true);
                                }}
                                className="font-bold text-xs sm:text-sm text-[#14221B] dark:text-[#FAF8F5] hover:text-[#C5A059] dark:hover:text-[#E5C583] transition-colors text-left block"
                              >
                                {patient.fullName}
                              </button>
                              <div className="flex items-center gap-1.5 text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] font-mono">
                                <span>{patient.patientNo}</span>
                                <span>•</span>
                                <span>{patient.gender}</span>
                                {patient.age ? <span>• {patient.age}y</span> : null}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Contact */}
                        <td className="py-3.5 px-4">
                          <a
                            href={`tel:${patient.phone}`}
                            className="font-medium text-[#14221B] dark:text-[#FAF8F5] hover:text-[#0E7C7B] flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3 text-[#0E7C7B] shrink-0" />
                            <span>{patient.phone}</span>
                          </a>
                          {patient.address && (
                            <p className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] truncate max-w-[130px]">
                              {patient.address}
                            </p>
                          )}
                        </td>

                        {/* Complaints & Diagnosis */}
                        <td className="py-3.5 px-4 hidden md:table-cell max-w-xs">
                          <p className="font-medium text-[#14221B] dark:text-[#FAF8F5] truncate text-xs" title={patient.diagnosis}>
                            {patient.diagnosis}
                          </p>
                          <p
                            className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] line-clamp-1 mt-0.5"
                            title={patient.chiefComplaints}
                          >
                            {patient.chiefComplaints}
                          </p>
                          {(patient.handwrittenNote ||
                            patient.handwrittenStrokes ||
                            (patient.extraFreeformNotes &&
                              Object.values(patient.extraFreeformNotes).some(Boolean))) && (
                            <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-md text-[9px] font-semibold bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583] border border-[#C5A059]/30">
                              <PenTool className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>Notepad</span>
                            </span>
                          )}
                        </td>

                        {/* Prescription */}
                        <td className="py-3.5 px-4 hidden lg:table-cell max-w-[200px]">
                          <p
                            className="font-mono text-[11px] font-semibold text-[#967531] dark:text-[#E5C583] truncate"
                            title={patient.prescription}
                          >
                            {patient.prescription}
                          </p>
                        </td>

                        {/* Visit Date & Revisit Count */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3 h-3 text-[#5C6B62]" />
                            <span className="text-xs font-medium text-[#14221B] dark:text-[#FAF8F5]">
                              {patient.visitDate}
                            </span>
                          </div>
                          <div className="mt-1">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-[#0D2820]/5 dark:bg-white/10 text-[#5C6B62] dark:text-[#A3ACA7]">
                              {totalVisits} {totalVisits === 1 ? "visit" : "visits"}
                            </span>
                          </div>
                        </td>

                        {/* Follow-up */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {getFollowUpBadge(patient.nextFollowUpDate)}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {/* View Patient File */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatient(patient);
                                setIsDetailOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                              title="View Complete Medical Chart"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {/* Record Revisit */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatient(patient);
                                setFormMode("revisit");
                                setIsFormOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-[#0E7C7B] hover:bg-[#0E7C7B]/10 transition-colors cursor-pointer"
                              title="Record Revisit Consultation"
                            >
                              <PlusCircle className="w-4 h-4" />
                            </button>

                            {/* Edit */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatient(patient);
                                setFormMode("edit");
                                setIsFormOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-[#C5A059] hover:bg-[#C5A059]/10 transition-colors cursor-pointer"
                              title="Edit Patient Details"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatient(patient);
                                setIsDeleteOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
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
      </main>

      {/* MODALS */}
      {/* 1. Patient Form Modal (Create, Edit, Revisit) */}
      <PatientFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleFormSubmit}
        initialData={selectedPatient}
        mode={formMode}
      />

      {/* 2. Patient Detail Modal (Full Medical File & Timeline) */}
      <PatientDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        patient={selectedPatient}
        onEdit={(p) => {
          setSelectedPatient(p);
          setFormMode("edit");
          setIsFormOpen(true);
        }}
        onDelete={(p) => {
          setSelectedPatient(p);
          setIsDeleteOpen(true);
        }}
        onAddRevisit={(p) => {
          setSelectedPatient(p);
          setFormMode("revisit");
          setIsFormOpen(true);
        }}
      />

      {/* 3. Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteConfirm}
        patient={selectedPatient}
      />

      {/* 4. Firebase Spark Plan & Status Modal */}
      <FirebaseStatusModal
        isOpen={isFirebaseModalOpen}
        onClose={() => setIsFirebaseModalOpen(false)}
        patients={patients}
        onSyncComplete={() => loadPatients(false)}
        isFirestoreLive={isFirestoreLive}
        firestoreError={firestoreError}
        onRetry={() => loadPatients(true)}
      />
    </div>
  );
}
