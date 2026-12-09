"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  ChevronDown,
  ChevronUp,
  Pill,
  Sparkles,
  History,
  Check,
  PenTool,
  FileText,
} from "lucide-react";
import { PatientRecord, PatientFormData, Gender } from "@/lib/patient-types";
import { FreeformPencilPad } from "./freeform-pencil-pad";

interface PatientFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (formData: PatientFormData, isRevisit?: boolean) => Promise<void>;
  initialData?: PatientRecord | null;
  mode: "create" | "edit" | "revisit";
}

// Helper to calculate future date string (YYYY-MM-DD)
function getFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

function PatientFormInner({
  onClose,
  onSubmit,
  initialData,
  mode,
  isPadExpanded,
  onToggleExpand,
}: {
  onClose: () => void;
  onSubmit: (formData: PatientFormData, isRevisit?: boolean) => Promise<void>;
  initialData?: PatientRecord | null;
  mode: "create" | "edit" | "revisit";
  isPadExpanded: boolean;
  onToggleExpand: () => void;
}) {
  const isRevisit = mode === "revisit";
  const isEdit = mode === "edit";
  const todayIso = new Date().toISOString().slice(0, 10);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMoreDetails, setShowMoreDetails] = useState(
    Boolean(initialData?.allergies || initialData?.pastMedicalHistory || initialData?.address)
  );

  // Core Essential Fields
  const [fullName, setFullName] = useState(initialData?.fullName || "");
  const [phone, setPhone] = useState(initialData?.phone || "");
  const [age, setAge] = useState<number | string>(initialData?.age ?? "");
  const [gender, setGender] = useState<Gender>(initialData?.gender || "Female");

  // Primary Clinical Consultation Fields
  const [chiefComplaints, setChiefComplaints] = useState(
    isRevisit ? "" : initialData?.chiefComplaints || ""
  );
  const [prescription, setPrescription] = useState(
    isRevisit ? "" : initialData?.prescription || ""
  );
  const [diagnosis, setDiagnosis] = useState(initialData?.diagnosis || "");
  const [nextFollowUpDate, setNextFollowUpDate] = useState(
    isEdit ? initialData?.nextFollowUpDate || "" : ""
  );

  // Optional Secondary Details
  const [allergies, setAllergies] = useState(initialData?.allergies || "");
  const [pastMedicalHistory, setPastMedicalHistory] = useState(
    initialData?.pastMedicalHistory || ""
  );
  const [address, setAddress] = useState(initialData?.address || "");
  const [email, setEmail] = useState(initialData?.email || "");

  // Freeform Apple Pencil Handwritten Note
  const [handwrittenNote, setHandwrittenNote] = useState<string | undefined>(
    isRevisit ? undefined : initialData?.handwrittenNote
  );
  const [noteMode, setNoteMode] = useState<"freeform" | "both" | "typed">(
    !isRevisit &&
      initialData?.handwrittenNote &&
      initialData?.chiefComplaints === "Handwritten Apple Pencil case note"
      ? "freeform"
      : "both"
  );

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();

    if (!fullName.trim()) {
      setError("Please enter the patient's name.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const formData: PatientFormData = {
        id: initialData?.id,
        patientNo: initialData?.patientNo,
        fullName: fullName.trim(),
        phone: phone.trim() || "Not Provided",
        age: age ? Number(age) || age : "",
        gender,
        chiefComplaints:
          chiefComplaints.trim() ||
          (handwrittenNote
            ? isRevisit
              ? "Revisit handwritten Apple Pencil note"
              : "Handwritten Apple Pencil case note"
            : isRevisit
            ? "Revisit follow-up consultation"
            : "General consultation"),
        prescription:
          prescription.trim() ||
          (handwrittenNote ? "See handwritten note" : "Under observation"),
        diagnosis: diagnosis.trim() || "Homoeopathic Evaluation",
        visitDate: todayIso,
        nextFollowUpDate: nextFollowUpDate || undefined,
        handwrittenNote: handwrittenNote || undefined,
        allergies: allergies.trim(),
        pastMedicalHistory: pastMedicalHistory.trim(),
        address: address.trim(),
        email: email.trim() || undefined,
      };

      await onSubmit(formData, isRevisit);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save record.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // Keyboard shortcut: Cmd+Enter or Ctrl+Enter to save immediately
  function handleKeyDown(e: React.KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
  }

  const modalTitle = isRevisit
    ? `Follow-up Visit • ${initialData?.fullName}`
    : isEdit
    ? `Edit Patient • ${initialData?.fullName}`
    : "Quick Patient Consultation";

  return (
    <div onKeyDown={handleKeyDown} className="flex flex-col max-h-[92vh]">
      {/* Minimal Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B]">
        <div className="flex items-center gap-2">
          {isRevisit ? (
            <History className="w-4 h-4 text-[#0E7C7B]" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#C5A059]" />
          )}
          <Dialog.Title className="text-base font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
            {modalTitle}
          </Dialog.Title>
          <span className="hidden sm:inline-block text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] ml-2">
            (Press ⌘+Enter to save)
          </span>
        </div>
        <Dialog.Close className="p-1.5 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] transition-colors cursor-pointer">
          <X className="w-5 h-5" />
        </Dialog.Close>
      </div>

      {/* Main Single-Screen Consultation Form */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
        {error && (
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium">
            {error}
          </div>
        )}

        {/* 1. Quick Patient Identity Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Full Name */}
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
              Patient Name *
            </label>
            <input
              type="text"
              autoFocus
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ramesh Kumar"
              required
              className="w-full px-3.5 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-sm font-semibold text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
            />
          </div>

          {/* Phone Number */}
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="w-full px-3.5 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-sm text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
            />
          </div>

          {/* Age & Gender compact */}
          <div className="sm:col-span-3 flex gap-2">
            <div className="w-1/2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                Age
              </label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Age"
                className="w-full px-2.5 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-sm text-[#14221B] dark:text-[#FAF8F5] text-center focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
              />
            </div>
            <div className="w-1/2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-1.5 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
              >
                <option value="Female">F</option>
                <option value="Male">M</option>
                <option value="Child">Child</option>
              </select>
            </div>
          </div>
        </div>

        {/* Mode Switcher: Apple Pencil Freeform vs Typed vs Both */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7]">
            Case Record Mode
          </span>
          <div
            role="group"
            aria-label="Case record input mode"
            className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/10 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]"
          >
            <button
              type="button"
              onClick={() => setNoteMode("freeform")}
              aria-pressed={noteMode === "freeform"}
              className={`min-h-8 px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                noteMode === "freeform"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-sm"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
              }`}
            >
              <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Apple Pencil Freeform</span>
            </button>
            <button
              type="button"
              onClick={() => setNoteMode("both")}
              aria-pressed={noteMode === "both"}
              className={`min-h-8 px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                noteMode === "both"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-sm"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
              }`}
            >
              <span>Both</span>
            </button>
            <button
              type="button"
              onClick={() => setNoteMode("typed")}
              aria-pressed={noteMode === "typed"}
              className={`min-h-8 px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                noteMode === "typed"
                  ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-sm"
                  : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Typed Only</span>
            </button>
          </div>
        </div>

        {/* Freeform Apple Pencil Pad */}
        {noteMode !== "typed" && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#967531] dark:text-[#E5C583] flex items-center gap-1.5">
                <PenTool className="w-3.5 h-3.5 text-[#C5A059]" aria-hidden="true" />
                <span>Freeform Handwritten Case Pad (Apple Pencil)</span>
              </label>
              {noteMode === "freeform" && (
                <span className="text-[10px] text-[#5C6B62] dark:text-[#A3ACA7]">
                  Write symptoms, case notes & Rx directly below
                </span>
              )}
            </div>
            <FreeformPencilPad
              value={handwrittenNote}
              onChange={setHandwrittenNote}
              isExpanded={isPadExpanded}
              onToggleExpand={onToggleExpand}
            />
          </div>
        )}

        {/* 2. Doctor's Consultation Pad: Complaints & Symptoms */}
        {noteMode !== "freeform" && (
        <>
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
            Complaints, Symptoms & Modalities
          </label>
          <textarea
            rows={3}
            value={chiefComplaints}
            onChange={(e) => setChiefComplaints(e.target.value)}
            placeholder="Type symptoms as the patient speaks (onset, triggers, sensations, modalities, sleep, mental state)..."
            className="w-full p-3 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-sm text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/50 focus:outline-none focus:ring-2 focus:ring-[#C5A059] leading-relaxed resize-y"
          />
        </div>

        {/* 3. Prescription & Remedies Given (Rx) */}
        <div className="p-3.5 rounded-2xl bg-[#C5A059]/5 dark:bg-[#C5A059]/10 border border-[#C5A059]/25">
          <div className="flex items-center gap-1.5 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#967531] dark:text-[#E5C583]">
            <Pill className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Prescription & Remedies Given (Rx)</span>
          </div>
          <textarea
            rows={2}
            value={prescription}
            onChange={(e) => setPrescription(e.target.value)}
            placeholder="e.g. Nux Vomica 200C - 4 pills stat at bedtime x 14 days; Robinia Q 10 drops after meals"
            className="w-full p-2.5 rounded-xl border border-[#C5A059]/30 bg-white dark:bg-[#070908] font-mono text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/50 focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
          />
        </div>
        </>
        )}

        {/* 4. Diagnosis & Follow-up Presets Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          {/* Quick Diagnosis / Case Note */}
          <div className={noteMode === "freeform" ? "sm:col-span-5" : "sm:col-span-6"}>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
              Diagnosis / Case Tag
            </label>
            <input
              type="text"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. GERD / Migraine / PCOS / Eczema"
              className="w-full px-3 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
            />
          </div>

          {/* Follow-up Quick Shortcuts */}
          <div className={noteMode === "freeform" ? "sm:col-span-7" : "sm:col-span-6"}>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7]">
                Next Follow-up
              </label>
              {nextFollowUpDate && (
                <span className="text-[10px] text-[#0E7C7B] font-semibold">
                  Scheduled: {nextFollowUpDate}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setNextFollowUpDate(getFutureDate(7))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  nextFollowUpDate === getFutureDate(7)
                    ? "bg-[#0E7C7B] text-white border-[#0E7C7B]"
                    : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#0E7C7B]"
                }`}
              >
                +7 Days
              </button>
              <button
                type="button"
                onClick={() => setNextFollowUpDate(getFutureDate(15))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  nextFollowUpDate === getFutureDate(15)
                    ? "bg-[#0E7C7B] text-white border-[#0E7C7B]"
                    : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#0E7C7B]"
                }`}
              >
                +15 Days
              </button>
              <button
                type="button"
                onClick={() => setNextFollowUpDate(getFutureDate(30))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  nextFollowUpDate === getFutureDate(30)
                    ? "bg-[#0E7C7B] text-white border-[#0E7C7B]"
                    : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#0E7C7B]"
                }`}
              >
                +1 Month
              </button>

              <div className="relative flex-1 min-w-[120px]">
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs text-[#14221B] dark:text-[#FAF8F5] focus:outline-none"
                />
              </div>

              {nextFollowUpDate && (
                <button
                  type="button"
                  onClick={() => setNextFollowUpDate("")}
                  className="p-1 rounded text-[#5C6B62] hover:text-red-500"
                  title="Clear follow-up"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 5. Collapsible Optional Details (Kept out of the way unless needed) */}
        <div className="pt-2 border-t border-[#E8E1D5]/60 dark:border-white/5">
          <button
            type="button"
            onClick={() => setShowMoreDetails(!showMoreDetails)}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
          >
            {showMoreDetails ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            <span>
              {showMoreDetails
                ? "Hide extra fields"
                : "Add extra details (Allergies, Medical History, Address, Email)"}
            </span>
          </button>

          {showMoreDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                  Known Allergies
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g. Dust, pollens, sulfa drugs"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs text-[#14221B] dark:text-[#FAF8F5]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                  Past Medical History
                </label>
                <input
                  type="text"
                  value={pastMedicalHistory}
                  onChange={(e) => setPastMedicalHistory(e.target.value)}
                  placeholder="e.g. Thyroid, Diabetes, Surgery"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs text-[#14221B] dark:text-[#FAF8F5]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                  Address / Locality
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Badarpur, New Delhi"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs text-[#14221B] dark:text-[#FAF8F5]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="patient@gmail.com"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-xs text-[#14221B] dark:text-[#FAF8F5]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Minimal Bottom Action Buttons */}
        <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 flex items-center justify-between">
          <span className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
            {isRevisit
              ? "Appends consultation note to patient chart"
              : "Saves patient into clinical record"}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-xs font-semibold shadow-md hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {isSubmitting
                  ? "Saving..."
                  : isRevisit
                  ? "Save Revisit Note"
                  : isEdit
                  ? "Update Patient"
                  : "Save Patient Record"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function PatientFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  mode,
}: PatientFormModalProps) {
  const [isPadExpanded, setIsPadExpanded] = useState(false);

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setIsPadExpanded(false);
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity" />
        <Dialog.Content
          className={`fixed left-1/2 top-1/2 z-50 w-full -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-[#E8E1D5] dark:border-[#C5A059]/30 bg-white dark:bg-[#0D1411] shadow-[0_25px_80px_-15px_rgba(0,0,0,0.5)] overflow-hidden transition-all ${
            isPadExpanded ? "max-w-4xl" : "max-w-2xl"
          }`}
        >
          {isOpen && (
            <PatientFormInner
              key={`${mode}-${initialData?.id || "new"}`}
              onClose={() => {
                setIsPadExpanded(false);
                onClose();
              }}
              onSubmit={onSubmit}
              initialData={initialData}
              mode={mode}
              isPadExpanded={isPadExpanded}
              onToggleExpand={() => setIsPadExpanded((v) => !v)}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
