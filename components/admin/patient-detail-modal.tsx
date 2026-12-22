"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Stethoscope,
  Pill,
  Clock,
  Printer,
  Edit,
  Trash2,
  PlusCircle,
  FileText,
  AlertCircle,
  ShieldCheck,
  PenTool,
  Download,
  Loader2,
} from "lucide-react";
import { HandwrittenPage, PatientRecord } from "@/lib/patient-types";
import { getHandwrittenNoteById } from "@/lib/patient-service";
import {
  isPlaceholderPrescription,
  isSafeImageDataUrl,
} from "@/lib/patient-history";

interface PatientDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: PatientRecord | null;
  isLoadingDetails?: boolean;
  onEdit: (patient: PatientRecord) => void;
  onDelete: (patient: PatientRecord) => void;
  onAddRevisit: (patient: PatientRecord) => void;
}

function FreeformFieldPreview({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
  return (
    <div className="mt-1.5 rounded-lg border border-[#E8E1D5] bg-[#FFFDF9] overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="w-full max-h-20 object-contain block"
        style={{
          backgroundImage:
            "radial-gradient(rgba(148, 138, 120, 0.35) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      />
    </div>
  );
}

export function PatientDetailModal({
  isOpen,
  onClose,
  patient,
  isLoadingDetails = false,
  onEdit,
  onDelete,
  onAddRevisit,
}: PatientDetailModalProps) {
  const [selectedNoteState, setSelectedNoteState] = useState<{
    patientId: string;
    idx: number | "all";
  }>({ patientId: patient?.id || "", idx: "all" });
  const [loadedNotePages, setLoadedNotePages] = useState<
    Record<string, HandwrittenPage[]>
  >({});
  const [loadingNoteRefId, setLoadingNoteRefId] = useState<string | null>(null);

  if (!patient) return null;

  const selectedNoteIdx =
    selectedNoteState.patientId === patient.id ? selectedNoteState.idx : "all";

  function setSelectedNoteIdx(idx: number | "all") {
    if (!patient) return;
    setSelectedNoteState({ patientId: patient.id, idx });
  }

  async function handleLoadNoteRef(noteRefId: string) {
    if (!patient || loadedNotePages[noteRefId] || loadingNoteRefId === noteRefId) {
      return;
    }
    setLoadingNoteRefId(noteRefId);
    try {
      const note = await getHandwrittenNoteById(patient.id, noteRefId);
      setLoadedNotePages((prev) => ({
        ...prev,
        [noteRefId]: note.pages || [],
      }));
    } catch {
      // Keep UI responsive if historical note fetch fails
    } finally {
      setLoadingNoteRefId((curr) => (curr === noteRefId ? null : curr));
    }
  }

  function handlePrint() {
    window.print();
  }

  const visits = patient.visitHistory || [];

  // Build deduplicated list of all handwritten notes across noteHistory, visitHistory & top-level
  const allNoteRevisions = (() => {
    const items: Array<{
      id: string;
      label: string;
      dateStr: string;
      prescription?: string;
      chiefComplaints?: string;
      handwrittenNote?: string;
      noteRefId?: string;
      notePageCount?: number;
      pages?: HandwrittenPage[];
    }> = [];
    const seenKeys = new Set<string>();

    const rawRevs = patient.noteHistory || [];
    for (let i = 0; i < rawRevs.length; i++) {
      const r = rawRevs[i];
      if (!r.handwrittenNote && !r.noteRefId) continue;
      const dedupeKey = r.noteRefId || r.handwrittenNote!;
      seenKeys.add(dedupeKey);
      const resolvedPages = r.noteRefId
        ? loadedNotePages[r.noteRefId] ||
          (r.noteRefId === patient.activeNoteId ? patient.handwrittenPages : undefined)
        : undefined;
      items.push({
        id: r.revisionId || `rev_${i}`,
        label:
          r.label ||
          (r.type === "initial"
            ? "Initial Note"
            : r.type === "revisit"
              ? "Revisit Note"
              : `Update #${i + 1}`),
        dateStr: r.savedAt
          ? new Date(r.savedAt).toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : r.visitDate,
        prescription: r.prescription,
        chiefComplaints: r.chiefComplaints,
        handwrittenNote: r.handwrittenNote,
        noteRefId: r.noteRefId,
        notePageCount: r.notePageCount,
        pages: resolvedPages,
      });
    }

    for (let i = 0; i < visits.length; i++) {
      const v = visits[i];
      const dedupeKey = v.noteRefId || v.handwrittenNote;
      if (dedupeKey && !seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        const resolvedPages = v.noteRefId
          ? loadedNotePages[v.noteRefId] ||
            (v.noteRefId === patient.activeNoteId ? patient.handwrittenPages : undefined)
          : undefined;
        items.push({
          id: v.visitId || `visit_${i}`,
          label: `Visit #${i + 1}`,
          dateStr: v.visitDate,
          prescription: v.prescription,
          chiefComplaints: v.chiefComplaints,
          handwrittenNote: v.handwrittenNote,
          noteRefId: v.noteRefId,
          notePageCount: v.notePageCount,
          pages: resolvedPages,
        });
      }
    }

    const activeKey = patient.activeNoteId || patient.handwrittenNote;
    if (activeKey && !seenKeys.has(activeKey)) {
      items.push({
        id: "latest_note",
        label: "Latest Note",
        dateStr: patient.updatedAt
          ? new Date(patient.updatedAt).toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : patient.visitDate,
        prescription: patient.prescription,
        chiefComplaints: patient.chiefComplaints,
        handwrittenNote: patient.handwrittenNote,
        noteRefId: patient.activeNoteId,
        notePageCount: patient.notePageCount || patient.handwrittenPages?.length,
        pages:
          (patient.activeNoteId ? loadedNotePages[patient.activeNoteId] : undefined) ||
          patient.handwrittenPages,
      });
    }

    return items;
  })();

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-[calc(100%-1.5rem)] sm:w-full max-w-4xl -translate-x-1/2 -translate-y-1/2 max-h-[92dvh] flex flex-col rounded-3xl border border-[#E8E1D5] dark:border-[#C5A059]/30 bg-white dark:bg-[#0D1411] shadow-[0_25px_80px_-15px_rgba(0,0,0,0.5)] overflow-hidden transition-all">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#0D2820]/10 dark:bg-[#C5A059]/15 flex items-center justify-center border border-[#C5A059]/30">
                <FileText className="w-5 h-5 text-[#C5A059]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <Dialog.Title className="text-lg font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
                    {patient.fullName}
                  </Dialog.Title>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583] border border-[#C5A059]/30">
                    {patient.patientNo}
                  </span>
                </div>
                <Dialog.Description className="text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  {patient.gender} • {patient.age ? `${patient.age} yrs` : "Age N/A"} • Registered {patient.createdAt ? new Date(patient.createdAt).toLocaleDateString("en-IN") : "Recently"}
                </Dialog.Description>
                {patient.extraFreeformNotes?.patientName && (
                  <div className="max-w-[240px]">
                    <FreeformFieldPreview
                      src={patient.extraFreeformNotes.patientName}
                      alt={`Handwritten name for ${patient.fullName}`}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white/70 dark:bg-white/5 text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:bg-black/5 transition-all cursor-pointer"
                title="Print Medical Case Sheet"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Case</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAddRevisit(patient);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E7C7B] text-white text-xs font-semibold hover:bg-[#0E7C7B]/90 transition-all cursor-pointer shadow-sm"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Record Revisit</span>
              </button>
              <Dialog.Close
                aria-label="Close modal"
                className="p-2 rounded-xl text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </Dialog.Close>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Demographic Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-[#FAF8F5] dark:bg-[#070908] border border-[#E8E1D5] dark:border-white/10 text-xs">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#C5A059] shrink-0" />
                <div>
                  <div className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] uppercase tracking-wider">Phone</div>
                  <a href={`tel:${patient.phone}`} className="font-semibold hover:underline">
                    {patient.phone}
                  </a>
                  {patient.extraFreeformNotes?.phone && (
                    <FreeformFieldPreview
                      src={patient.extraFreeformNotes.phone}
                      alt="Handwritten phone number"
                    />
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#0E7C7B] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] uppercase tracking-wider">Email</div>
                  <div className="font-semibold truncate max-w-[140px]">
                    {patient.email ||
                      (patient.extraFreeformNotes?.email
                        ? "Handwritten"
                        : isLoadingDetails
                          ? "Loading..."
                          : "Not recorded")}
                  </div>
                  {patient.extraFreeformNotes?.email && (
                    <FreeformFieldPreview
                      src={patient.extraFreeformNotes.email}
                      alt="Handwritten email"
                    />
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#C5A059] shrink-0" />
                <div>
                  <div className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] uppercase tracking-wider">Next Follow-up</div>
                  <div className="font-semibold text-[#0E7C7B] dark:text-[#6EE7B7]">
                    {patient.nextFollowUpDate || "None scheduled"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#34D399] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] uppercase tracking-wider">Address</div>
                  <div className="font-semibold truncate max-w-[140px]">
                    {patient.address || (patient.extraFreeformNotes?.address ? "Handwritten" : "Not recorded")}
                  </div>
                  {patient.extraFreeformNotes?.address && (
                    <FreeformFieldPreview
                      src={patient.extraFreeformNotes.address}
                      alt="Handwritten address"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Clinical Overview Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Chief Complaints */}
              <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B] shadow-sm">
                <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#14221B] dark:text-[#FAF8F5] uppercase tracking-wider">
                  <Stethoscope className="w-4 h-4 text-[#C5A059]" />
                  <span>Chief Complaints & Symptoms</span>
                </div>
                <p className="text-xs sm:text-sm text-[#14221B] dark:text-[#FAF8F5] whitespace-pre-wrap leading-relaxed">
                  {patient.chiefComplaints}
                </p>
              </div>

              {/* Latest Diagnosis & Case Notes */}
              <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B] shadow-sm">
                <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#14221B] dark:text-[#FAF8F5] uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4 text-[#0E7C7B]" />
                  <span>Clinical Diagnosis / Miasmatic Notes</span>
                </div>
                <p className="text-xs sm:text-sm text-[#14221B] dark:text-[#FAF8F5] font-medium leading-relaxed">
                  {patient.diagnosis}
                </p>
                {patient.extraFreeformNotes?.diagnosis && (
                  <FreeformFieldPreview
                    src={patient.extraFreeformNotes.diagnosis}
                    alt="Handwritten diagnosis or case tag"
                  />
                )}
              </div>

              {/* Latest Prescription (hidden when only a placeholder and handwritten note exists) */}
              {(!isPlaceholderPrescription(patient.prescription) ||
                allNoteRevisions.length === 0) && (
                <div className="p-4 rounded-2xl border border-[#C5A059]/30 bg-[#C5A059]/5 dark:bg-[#C5A059]/10 shadow-sm md:col-span-2">
                  <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#967531] dark:text-[#E5C583] uppercase tracking-wider">
                    <Pill className="w-4 h-4 text-[#C5A059]" />
                    <span>Prescription / Homoeopathic Remedies Given</span>
                  </div>
                  <p className="text-xs sm:text-sm font-mono text-[#14221B] dark:text-[#FAF8F5] whitespace-pre-wrap leading-relaxed font-semibold">
                    {patient.prescription}
                  </p>
                </div>
              )}

              {/* Handwritten Notepad & Full Revision History */}
              {allNoteRevisions.length > 0 && (
                <div className="p-4 rounded-2xl border border-[#C5A059]/30 bg-white dark:bg-[#090D0B] shadow-sm md:col-span-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#967531] dark:text-[#E5C583] uppercase tracking-wider">
                      <PenTool className="w-4 h-4 text-[#C5A059]" aria-hidden="true" />
                      <span>
                        Handwritten Notepad ({allNoteRevisions.length}{" "}
                        {allNoteRevisions.length === 1 ? "Version" : "Saved Versions"})
                      </span>
                    </div>

                    {allNoteRevisions.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedNoteIdx("all")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                            selectedNoteIdx === "all"
                              ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] border-transparent"
                              : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
                          }`}
                        >
                          All ({allNoteRevisions.length})
                        </button>
                        {allNoteRevisions.map((rev, idx) => (
                          <button
                            key={rev.id}
                            type="button"
                            onClick={() => setSelectedNoteIdx(idx)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                              selectedNoteIdx === idx
                                ? "bg-[#0E7C7B] text-white border-[#0E7C7B]"
                                : "border-[#E8E1D5] dark:border-white/15 text-[#5C6B62] dark:text-[#A3ACA7]"
                            }`}
                          >
                            #{idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    {(selectedNoteIdx === "all"
                      ? [...allNoteRevisions].reverse()
                      : [allNoteRevisions[selectedNoteIdx] || allNoteRevisions[allNoteRevisions.length - 1]]
                    ).map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-xl border border-[#E8E1D5] dark:border-white/10 overflow-hidden bg-[#FAF8F5] dark:bg-[#070908]"
                      >
                        <div className="px-3 py-2 border-b border-[#E8E1D5] dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#14221B] dark:text-[#FAF8F5]">
                              {rev.label}
                            </span>
                            <span className="text-[#5C6B62] dark:text-[#A3ACA7]">
                              • {rev.dateStr}
                            </span>
                          </div>
                          {rev.handwrittenNote &&
                            isSafeImageDataUrl(rev.handwrittenNote) && (
                            <a
                              href={rev.handwrittenNote}
                              download={`${patient.patientNo || "patient"}_${rev.id}.png`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E8E1D5] dark:border-white/10 text-[10px] font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:bg-black/5 dark:hover:bg-white/5"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" />
                              <span>Save PNG</span>
                            </a>
                          )}
                        </div>
                        {((rev.prescription &&
                          !isPlaceholderPrescription(rev.prescription)) ||
                          rev.chiefComplaints) && (
                          <div className="px-3 py-1.5 border-b border-[#E8E1D5]/70 dark:border-white/5 flex flex-wrap gap-3 text-[11px] text-[#4D5C53] dark:text-[#B8C2BC]">
                            {rev.prescription &&
                              !isPlaceholderPrescription(rev.prescription) && (
                                <span>
                                  <strong>Rx:</strong> {rev.prescription}
                                </span>
                              )}
                            {rev.chiefComplaints && (
                              <span>
                                <strong>Notes:</strong> {rev.chiefComplaints}
                              </span>
                            )}
                          </div>
                        )}
                          {rev.pages && rev.pages.length > 0 ? (
                            <div className="p-3 bg-[#FFFDF9] space-y-3">
                              {rev.pages.map((pg, pgIdx) =>
                                pg.imageDataUrl && isSafeImageDataUrl(pg.imageDataUrl) ? (
                                  <figure key={`${rev.id}_pg_${pg.pageIndex ?? pgIdx}`} className="space-y-1">
                                    {rev.pages!.length > 1 && (
                                      <figcaption className="text-[10px] font-mono font-semibold text-[#5C6B62] flex items-center justify-between">
                                        <span>Page {pgIdx + 1} of {rev.pages!.length}</span>
                                        <a
                                          href={pg.imageDataUrl}
                                          download={`${patient.patientNo || "patient"}_${rev.id}_p${pgIdx + 1}.webp`}
                                          className="inline-flex items-center gap-1 text-[#0E7C7B] hover:underline"
                                        >
                                          <Download className="w-3 h-3" aria-hidden="true" />
                                          <span>Save Page</span>
                                        </a>
                                      </figcaption>
                                    )}
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={pg.imageDataUrl}
                                      alt={`${rev.label} page ${pgIdx + 1} for ${patient.fullName}`}
                                      className="w-auto max-w-full max-h-[560px] h-auto block mx-auto object-contain rounded-lg border border-[#E8E1D5]/70"
                                      style={{
                                        backgroundImage:
                                          "radial-gradient(rgba(148, 138, 120, 0.38) 1.15px, transparent 1.15px)",
                                        backgroundSize: "24px 24px",
                                      }}
                                    />
                                  </figure>
                                ) : null
                              )}
                            </div>
                          ) : rev.handwrittenNote &&
                            isSafeImageDataUrl(rev.handwrittenNote) ? (
                            <figure className="p-3 bg-[#FFFDF9] flex justify-center">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={rev.handwrittenNote}
                                alt={`${rev.label} handwritten clinical note for ${patient.fullName}`}
                                className="w-auto max-w-full max-h-[520px] h-auto block object-contain rounded-lg"
                                style={{
                                  backgroundImage:
                                    "radial-gradient(rgba(148, 138, 120, 0.38) 1.15px, transparent 1.15px)",
                                  backgroundSize: "24px 24px",
                                }}
                              />
                            </figure>
                          ) : rev.noteRefId ? (
                            <div className="p-4 flex items-center justify-between gap-2 text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                              <span>
                                Saved multi-page handwritten note
                                {rev.notePageCount ? ` (${rev.notePageCount} pages)` : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleLoadNoteRef(rev.noteRefId!)}
                                disabled={loadingNoteRefId === rev.noteRefId}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E7C7B] text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                              >
                                {loadingNoteRefId === rev.noteRefId && (
                                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                )}
                                <span>Load Pages</span>
                              </button>
                            </div>
                          ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Background / Allergies */}
              <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B]">
                <div className="flex items-center gap-2 mb-1.5 text-xs font-bold text-[#5C6B62] dark:text-[#A3ACA7] uppercase tracking-wider">
                  <span>Past Medical History</span>
                </div>
                <p className="text-xs text-[#14221B] dark:text-[#FAF8F5]">
                  {patient.pastMedicalHistory ||
                    (patient.extraFreeformNotes?.pastMedicalHistory
                      ? "Handwritten medical history:"
                      : "No significant medical history reported.")}
                </p>
                {patient.extraFreeformNotes?.pastMedicalHistory && (
                  <FreeformFieldPreview
                    src={patient.extraFreeformNotes.pastMedicalHistory}
                    alt="Handwritten past medical history"
                  />
                )}
              </div>

              <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B]">
                <div className="flex items-center gap-2 mb-1.5 text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Known Allergies</span>
                </div>
                <p className="text-xs text-[#14221B] dark:text-[#FAF8F5]">
                  {patient.allergies ||
                    (patient.extraFreeformNotes?.allergies
                      ? "Handwritten allergies:"
                      : "No drug or environmental allergies known.")}
                </p>
                {patient.extraFreeformNotes?.allergies && (
                  <FreeformFieldPreview
                    src={patient.extraFreeformNotes.allergies}
                    alt="Handwritten known allergies"
                  />
                )}
              </div>
            </div>

            {/* Longitudinal Revisit History Timeline */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#0E7C7B]" />
                  <h3 className="text-sm font-bold font-serif text-[#14221B] dark:text-[#FAF8F5]">
                    {isLoadingDetails && visits.length === 0
                      ? "Longitudinal Revisit History (Loading...)"
                      : `Longitudinal Revisit History (${visits.length} recorded consultations)`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddRevisit(patient);
                  }}
                  className="text-xs text-[#0E7C7B] hover:underline font-semibold cursor-pointer"
                >
                  + Add Revisit Note
                </button>
              </div>

              {isLoadingDetails && visits.length === 0 ? (
                <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 flex items-center justify-center gap-2 text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0E7C7B]" aria-hidden="true" />
                  <span>Loading full consultation history &amp; handwritten notes...</span>
                </div>
              ) : visits.length === 0 ? (
                <div className="p-4 rounded-2xl border border-dashed border-[#E8E1D5] dark:border-white/10 text-center text-xs text-[#5C6B62]">
                  Initial visit recorded on {patient.visitDate}. No subsequent revisits logged yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {visits.map((v, i) => (
                    <div
                      key={v.visitId || i}
                      className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5]/50 dark:bg-[#070908]/50 text-xs space-y-2 relative"
                    >
                      <div className="flex items-center justify-between border-b border-[#E8E1D5] dark:border-white/10 pb-2">
                        <span className="font-bold text-[#14221B] dark:text-[#FAF8F5]">
                          Visit #{i + 1} • {v.visitDate}
                        </span>
                        {v.nextFollowUpDate && (
                          <span className="text-[11px] text-[#0E7C7B] font-semibold">
                            Next Follow-up: {v.nextFollowUpDate}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div>
                          <span className="text-[10px] text-[#5C6B62] uppercase tracking-wider block font-semibold">
                            Symptoms / Progress
                          </span>
                          <p className="text-xs text-[#14221B] dark:text-[#FAF8F5]">
                            {v.chiefComplaints}
                          </p>
                        </div>
                        {(!isPlaceholderPrescription(v.prescription) ||
                          !v.handwrittenNote) && (
                          <div>
                            <span className="text-[10px] text-[#5C6B62] uppercase tracking-wider block font-semibold">
                              Prescription Given
                            </span>
                            <p className="text-xs font-mono font-semibold text-[#14221B] dark:text-[#FAF8F5]">
                              {v.prescription}
                            </p>
                          </div>
                        )}
                      </div>
                      {v.notes && (
                        <div className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] italic">
                          Notes: {v.notes}
                        </div>
                      )}
                      {v.handwrittenNote &&
                        isSafeImageDataUrl(v.handwrittenNote) &&
                        !allNoteRevisions.some(
                          (rev) => rev.handwrittenNote === v.handwrittenNote
                        ) && (
                        <div className="pt-2">
                          <span className="text-[10px] text-[#967531] dark:text-[#E5C583] uppercase tracking-wider block font-semibold mb-1">
                            Handwritten Note
                          </span>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={v.handwrittenNote}
                            alt={`Handwritten visit note from ${v.visitDate}`}
                            className="w-auto max-w-full max-h-[420px] h-auto object-contain rounded-xl border border-[#E8E1D5] bg-[#FFFDF9]"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer Controls */}
          <div className="px-6 py-4 border-t border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete(patient);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Record</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(patient);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] hover:bg-black/5 transition-all cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Details</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#0D2820] text-white dark:bg-white dark:text-[#08170F] text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
