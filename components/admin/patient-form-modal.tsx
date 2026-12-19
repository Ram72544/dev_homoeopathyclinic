"use client";

import { useEffect, useRef, useState } from "react";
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
  PanelRightOpen,
  PanelRightClose,
  Tag,
  CalendarClock,
  ClipboardList,
} from "lucide-react";
import {
  PatientRecord,
  PatientFormData,
  Gender,
  HandwrittenPage,
} from "@/lib/patient-types";
import { getLocalDateISO } from "@/lib/local-date";
import dynamic from "next/dynamic";
import { ModernDatePicker } from "@/components/ui/modern-date-picker";
import { isValidOptionalIndianMobile } from "@/lib/phone-validation";
import type { FreeformPencilPadHandle } from "./freeform-pencil-pad";

const FreeformPencilPad = dynamic(
  () => import("./freeform-pencil-pad").then((m) => m.FreeformPencilPad),
  { ssr: false }
);

interface PatientFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (formData: PatientFormData, isRevisit?: boolean) => Promise<void>;
  initialData?: PatientRecord | null;
  mode: "create" | "edit" | "revisit";
}

const QUICK_CASE_TAGS = [
  {
    label: "Migraine",
    detail: "Migraine — recurring headaches / migraine cases",
  },
  {
    label: "GERD",
    detail: "GERD — acidity, acid reflux, gas, or indigestion",
  },
  {
    label: "PCOS",
    detail: "PCOS — hormonal / polycystic ovary syndrome cases",
  },
  {
    label: "Eczema",
    detail: "Eczema — chronic skin rashes, itching, or dermatitis",
  },
  {
    label: "Allergic Asthma",
    detail: "Allergic Asthma — allergies, wheezing, or breathing issues",
  },
  {
    label: "Thyroid",
    detail: "Thyroid — hypo/hyperthyroidism or hormonal imbalance",
  },
  {
    label: "Arthritis",
    detail: "Arthritis — joint pain, stiffness, or inflammation",
  },
  {
    label: "Hair Fall",
    detail: "Hair Fall — alopecia, thinning, or scalp issues",
  },
  {
    label: "Pediatric",
    detail: "Pediatric — children's health cases",
  },
  {
    label: "Sinusitis",
    detail: "Sinusitis — sinus congestion, cold, or nasal allergy",
  },
] as const;

// Helper to calculate future date string (YYYY-MM-DD)
function getFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return getLocalDateISO(d);
}

function PatientFormInner({
  onClose,
  onSubmit,
  initialData,
  mode,
  noteMode,
  onModeChange,
  registerCloseHandler,
}: {
  onClose: () => void;
  onSubmit: (formData: PatientFormData, isRevisit?: boolean) => Promise<void>;
  initialData?: PatientRecord | null;
  mode: "create" | "edit" | "revisit";
  noteMode: "notepad" | "manual";
  onModeChange: (mode: "notepad" | "manual") => void;
  registerCloseHandler: (handler: () => void) => void;
}) {
  const isRevisit = mode === "revisit";
  const isEdit = mode === "edit";
  const todayIso = getLocalDateISO();
  const pencilPadRef = useRef<FreeformPencilPadHandle | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMoreDetails, setShowMoreDetails] = useState(
    Boolean(
      initialData?.allergies ||
      initialData?.pastMedicalHistory ||
      initialData?.address ||
      initialData?.email
    )
  );
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);
  const [showKeyboardFields, setShowKeyboardFields] = useState(
    Boolean(
      initialData?.fullName ||
      (initialData?.phone && initialData.phone !== "Not Provided") ||
      initialData?.age ||
      initialData?.allergies ||
      initialData?.pastMedicalHistory ||
      initialData?.address ||
      initialData?.email
    )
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

  // Freeform Handwritten Notepad
  const [handwrittenNote, setHandwrittenNote] = useState<string | undefined>(
    isRevisit ? undefined : initialData?.handwrittenNote
  );
  const [handwrittenStrokes, setHandwrittenStrokes] = useState<string | undefined>(
    isRevisit ? undefined : initialData?.handwrittenStrokes
  );
  const [handwrittenPages, setHandwrittenPages] = useState<HandwrittenPage[] | undefined>(
    isRevisit ? undefined : initialData?.handwrittenPages
  );
  const [hoveredCaseTagDetail, setHoveredCaseTagDetail] = useState<string | null>(
    null
  );
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const hasUnsavedChanges =
    fullName !== (initialData?.fullName || "") ||
    phone !== (initialData?.phone || "") ||
    String(age ?? "") !== String(initialData?.age ?? "") ||
    gender !== (initialData?.gender || "Female") ||
    chiefComplaints !== (isRevisit ? "" : initialData?.chiefComplaints || "") ||
    prescription !== (isRevisit ? "" : initialData?.prescription || "") ||
    diagnosis !== (initialData?.diagnosis || "") ||
    nextFollowUpDate !== (isEdit ? initialData?.nextFollowUpDate || "" : "") ||
    allergies !== (initialData?.allergies || "") ||
    pastMedicalHistory !== (initialData?.pastMedicalHistory || "") ||
    address !== (initialData?.address || "") ||
    email !== (initialData?.email || "") ||
    handwrittenNote !== (isRevisit ? undefined : initialData?.handwrittenNote) ||
    handwrittenStrokes !==
      (isRevisit ? undefined : initialData?.handwrittenStrokes) ||
    Boolean(handwrittenPages && handwrittenPages.length !== (isRevisit ? 0 : initialData?.handwrittenPages?.length || 0));

  function requestClose() {
    if (isSubmitting) return;
    if (showCloseConfirm) {
      setShowCloseConfirm(false);
      return;
    }
    if (hasUnsavedChanges) {
      setShowCloseConfirm(true);
      return;
    }
    onClose();
  }

  useEffect(() => {
    registerCloseHandler(requestClose);
  });

  async function handleSaveAndClose() {
    setShowCloseConfirm(false);
    await handleSubmit();
  }

  const closeConfirmDialog = showCloseConfirm ? (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="unsaved-patient-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          setShowCloseConfirm(false);
        }
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#C5A059]/40 bg-white dark:bg-[#0D1411] p-5 shadow-2xl space-y-4">
        <div className="space-y-1.5">
          <h3
            id="unsaved-patient-title"
            className="text-base font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]"
          >
            Save Patient Details?
          </h3>
          <p className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] leading-relaxed">
            You have unsaved changes. Would you like to save this patient record before closing or discard your changes?
          </p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setShowCloseConfirm(false);
              onClose();
            }}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/50 cursor-pointer"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSaveAndClose}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();

    const flushed = pencilPadRef.current?.flushExport();
    const resolvedNote = flushed ? flushed.imageDataUrl : handwrittenNote;
    const resolvedStrokes = flushed ? flushed.strokesJson : handwrittenStrokes;
    const resolvedPages = flushed ? flushed.pages : handwrittenPages;

    const hasHandwrittenContent = Boolean(
      resolvedNote || resolvedStrokes || (resolvedPages && resolvedPages.length > 0)
    );
    const trimmedName = fullName.trim();

    if (!trimmedName && !(noteMode === "notepad" && hasHandwrittenContent)) {
      setError(
        noteMode === "notepad"
          ? "Please enter a patient name above or write on the notepad."
          : "Please enter the patient's name."
      );
      return;
    }

    const trimmedPhone = phone.trim();
    if (!isValidOptionalIndianMobile(trimmedPhone)) {
      setError("Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9 (or leave blank).");
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid email address (or leave blank).");
      return;
    }

    const resolvedName =
      trimmedName ||
      `Notepad Case • ${new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`;

    setIsSubmitting(true);
    setError(null);

    try {
      const formData: PatientFormData = {
        id: initialData?.id,
        patientNo: initialData?.patientNo,
        fullName: resolvedName,
        phone: phone.trim() || "Not Provided",
        age: age ? Number(age) || age : "",
        gender,
        chiefComplaints:
          chiefComplaints.trim() ||
          (hasHandwrittenContent
            ? isRevisit
              ? "Revisit handwritten notepad note"
              : "Handwritten notepad case note"
            : isRevisit
              ? "Revisit follow-up consultation"
              : "General consultation"),
        prescription:
          prescription.trim() ||
          (hasHandwrittenContent ? "See handwritten note" : "Under observation"),
        diagnosis: diagnosis.trim() || "Homoeopathic Evaluation",
        visitDate: todayIso,
        nextFollowUpDate: nextFollowUpDate || undefined,
        handwrittenNote: resolvedNote || undefined,
        handwrittenStrokes: resolvedStrokes || undefined,
        handwrittenPages: resolvedPages && resolvedPages.length > 0 ? resolvedPages : undefined,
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

  function toggleCaseTag(tag: string) {
    const existing = diagnosis
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const exists = existing.some((t) => t.toLowerCase() === tag.toLowerCase());
    const next = exists
      ? existing.filter((t) => t.toLowerCase() !== tag.toLowerCase())
      : [...existing, tag];
    setDiagnosis(next.join(", "));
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

  const renderIdentityFields = (autoFocusName = false) => (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
      {/* Full Name */}
      <div className="sm:col-span-5 min-w-0">
        <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
          Patient Name {noteMode === "manual" ? "*" : ""}
        </label>
        <input
          type="text"
          autoFocus={autoFocusName}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Patient Name"
          required={noteMode === "manual"}
          className="w-full px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-sm font-semibold text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
        />
      </div>

      {/* Phone Number */}
      <div className="sm:col-span-4 min-w-0">
        <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
          Phone Number
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="10-digit mobile"
          className="w-full px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-sm text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
        />
      </div>

      {/* Age & Gender compact */}
      <div className="sm:col-span-3 min-w-0 flex gap-2">
        <div className="w-1/2 min-w-0">
          <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
            Age
          </label>
          <input
            type="number"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="Age"
            className="w-full px-2.5 py-1.5 sm:py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-sm text-[#14221B] dark:text-[#FAF8F5] text-center focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
          />
        </div>
        <div className="w-1/2 min-w-0">
          <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
            Gender
          </label>
          <select
            value={gender}
            onChange={(e) => setGender(e.target.value as Gender)}
            className="w-full px-1.5 py-1.5 sm:py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
          >
            <option value="Female">F</option>
            <option value="Male">M</option>
            <option value="Child">Child</option>
          </select>
        </div>
      </div>
    </div>
  );

  const saveLabel = isSubmitting
    ? "Saving..."
    : isRevisit
      ? "Save Revisit Note"
      : isEdit
        ? "Update Patient"
        : "Save Patient Record";

  // Reusable Case Tag & Follow-up blocks
  const renderCaseTagControls = (compact = false) => (
    <div>
      <label
        htmlFor={compact ? "notepad-case-tag" : "patient-case-tag"}
        className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1"
      >
        Diagnosis / Case Tag
      </label>
      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
        {QUICK_CASE_TAGS.map((tag) => {
          const active = diagnosis
            .split(",")
            .some((t) => t.trim().toLowerCase() === tag.label.toLowerCase());
          return (
            <button
              key={tag.label}
              type="button"
              onClick={() => toggleCaseTag(tag.label)}
              onMouseEnter={() => setHoveredCaseTagDetail(tag.detail)}
              onMouseLeave={() => setHoveredCaseTagDetail(null)}
              onFocus={() => setHoveredCaseTagDetail(tag.detail)}
              onBlur={() => setHoveredCaseTagDetail(null)}
              title={tag.detail}
              aria-label={tag.detail}
              aria-pressed={active}
              className={`group/tag relative min-h-7 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${active
                  ? "bg-[#C5A059] text-[#08170F] border-[#C5A059] font-semibold"
                  : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#C5A059]"
                }`}
            >
              <span>{tag.label}</span>
              <span
                role="tooltip"
                className="hidden sm:block pointer-events-none opacity-0 translate-y-1 group-hover/tag:opacity-100 group-hover/tag:translate-y-0 group-focus-visible/tag:opacity-100 group-focus-visible/tag:translate-y-0 transition-all duration-150 absolute bottom-full left-0 mb-1.5 z-40 w-max max-w-[230px] whitespace-normal text-left px-2.5 py-1.5 rounded-lg bg-[#0D2820] dark:bg-[#141D18] text-[#FAF8F5] border border-[#C5A059]/60 shadow-xl text-[11px] font-normal leading-snug"
              >
                {tag.detail}
              </span>
            </button>
          );
        })}
      </div>
      <div
        className={`mb-2 px-2.5 py-1 rounded-lg border text-[11px] leading-snug transition-colors ${hoveredCaseTagDetail
            ? "bg-[#0D2820] dark:bg-[#19241E] border-[#C5A059]/60 text-[#FAF8F5] font-medium shadow-xs"
            : "bg-black/[0.02] dark:bg-white/[0.02] border-transparent text-[#5C6B62]/80 dark:text-[#A3ACA7]/70"
          }`}
      >
        {hoveredCaseTagDetail ?? "Hover over any tag above to see what it covers"}
      </div>
      <input
        id={compact ? "notepad-case-tag" : "patient-case-tag"}
        type="text"
        enterKeyHint="done"
        value={diagnosis}
        onChange={(e) => setDiagnosis(e.target.value)}
        onFocus={(e) =>
          e.currentTarget.scrollIntoView({ block: "nearest", behavior: "smooth" })
        }
        placeholder={compact ? "Optional custom tag (keyboard)..." : "Tap a tag above or type custom tag..."}
        className="w-full px-3 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs font-medium text-[#14221B] dark:text-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
      />
    </div>
  );

  const renderFollowUpControls = (compact = false) => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7]">
          Next Follow-up
        </label>
        {nextFollowUpDate && (
          <span className="text-[10px] text-[#0E7C7B] font-semibold">
            {nextFollowUpDate}
          </span>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { label: "+7 Days", days: 7 },
            { label: "+15 Days", days: 15 },
            { label: "+1 Month", days: 30 },
          ].map((preset) => {
            const targetDate = getFutureDate(preset.days);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => setNextFollowUpDate(targetDate)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${nextFollowUpDate === targetDate
                    ? "bg-[#0E7C7B] text-white border-[#0E7C7B]"
                    : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#0E7C7B]"
                  }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <ModernDatePicker
          value={nextFollowUpDate}
          onChange={setNextFollowUpDate}
          compact
          popoverPlacement={compact ? "top-right" : "top-left"}
          placeholder="Select follow-up date..."
        />
      </div>
    </div>
  );

  const renderModeSwitcher = () => (
    <div
      role="group"
      aria-label="Case record input mode"
      className="inline-flex rounded-xl border border-[#E8E1D5] dark:border-white/10 p-0.5 bg-[#FAF8F5] dark:bg-[#070908]"
    >
      <button
        type="button"
        onClick={() => onModeChange("manual")}
        aria-pressed={noteMode === "manual"}
        className={`min-h-8 px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${noteMode === "manual"
            ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-sm"
            : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
          }`}
      >
        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Manual Form</span>
      </button>
      <button
        type="button"
        onClick={() => onModeChange("notepad")}
        aria-pressed={noteMode === "notepad"}
        className={`min-h-8 px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${noteMode === "notepad"
            ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] shadow-sm"
            : "text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5]"
          }`}
      >
        <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Notepad</span>
      </button>
    </div>
  );

  // ============================================================================
  // FULL-PAGE FREEFORM NOTEPAD WORKSPACE (Header + Blank Dotted Paper + Side Panel)
  // ============================================================================
  if (noteMode === "notepad") {
    return (
      <div onKeyDown={handleKeyDown} className="flex flex-col h-full">
        {/* Compact Single-Row Top Header Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {isRevisit ? (
                <History className="w-4 h-4 text-[#0E7C7B] shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#C5A059] shrink-0" />
              )}
              <Dialog.Title className="text-sm sm:text-base font-serif font-bold text-[#14221B] dark:text-[#FAF8F5] truncate">
                {modalTitle}
              </Dialog.Title>
              <span className="hidden md:inline-block text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                • Write all details on notepad (keyboard optional)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {renderModeSwitcher()}

              <button
                type="button"
                onClick={() => setIsSidePanelOpen((v) => !v)}
                aria-pressed={isSidePanelOpen}
                aria-label={isSidePanelOpen ? "Hide options side panel" : "Show options side panel"}
                className={`min-h-8 px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${isSidePanelOpen
                    ? "border-[#C5A059]/60 bg-[#C5A059]/15 text-[#967531] dark:text-[#E5C583]"
                    : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7]"
                  }`}
              >
                {isSidePanelOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isSidePanelOpen ? "Hide Panel" : "Options"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={isSubmitting}
                className="min-h-8 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0D2820] to-[#153E30] dark:from-[#C5A059] dark:to-[#E5C583] text-white dark:text-[#08170F] text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saveLabel}</span>
              </button>

              <button
                type="button"
                onClick={requestClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {renderIdentityFields(false)}

          {/* Preserved older notes notice + Revisit continue option */}
          {(isEdit || isRevisit) && (initialData?.handwrittenNote || initialData?.activeNoteId || (initialData?.handwrittenPages && initialData.handwrittenPages.length > 0)) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0E7C7B]/10 border border-[#0E7C7B]/25 text-[11px] text-[#0E7C7B] dark:text-[#2DD4BF]">
              <span>
                {isRevisit
                  ? "Fresh revisit sheet ready — previous note stays saved in Patient History."
                  : "Older notes preserved — write below directly. Refine is optional; Update saves everything."}
              </span>
              {isRevisit && !handwrittenNote && !(handwrittenPages && handwrittenPages.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setHandwrittenNote(initialData.handwrittenNote);
                    setHandwrittenStrokes(initialData.handwrittenStrokes);
                    setHandwrittenPages(initialData.handwrittenPages);
                  }}
                  className="px-2.5 py-0.5 rounded-lg bg-[#0E7C7B] text-white font-semibold hover:opacity-90 cursor-pointer shrink-0"
                >
                  Load Older Note to Append
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="p-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium">
              {error}
            </div>
          )}
        </div>

        {/* Main Workspace: Full-Height Blank Dotted Paper + Collapsible Right Side Panel */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {/* Blank Freeform Sheet */}
          <div className="flex-1 min-w-0 h-full">
            <FreeformPencilPad
              ref={pencilPadRef}
              value={handwrittenNote}
              strokesValue={handwrittenStrokes}
              pagesValue={handwrittenPages}
              onChange={(pngUrl, strokesJson, pages) => {
                setHandwrittenNote(pngUrl);
                setHandwrittenStrokes(strokesJson);
                setHandwrittenPages(pages);
              }}
              onExtractedFields={(extracted) => {
                if (extracted.patientName && !fullName.trim()) {
                  setFullName(extracted.patientName);
                }
                if (extracted.phone && (!phone.trim() || phone === "Not Provided")) {
                  setPhone(extracted.phone);
                }
                if (extracted.age && !String(age ?? "").trim()) {
                  setAge(extracted.age);
                }
                if (extracted.diagnosis && (!diagnosis.trim() || diagnosis === "Homoeopathic Evaluation")) {
                  setDiagnosis(extracted.diagnosis);
                }
                if (extracted.chiefComplaints) {
                  setChiefComplaints((prev) => {
                    const cleanPrev = prev.trim();
                    if (
                      !cleanPrev ||
                      cleanPrev === "Handwritten notepad case note" ||
                      cleanPrev === "Revisit handwritten notepad note"
                    ) {
                      return extracted.chiefComplaints!;
                    }
                    if (!cleanPrev.includes(extracted.chiefComplaints!)) {
                      return `${cleanPrev}\n${extracted.chiefComplaints}`;
                    }
                    return prev;
                  });
                }
                if (extracted.prescription) {
                  setPrescription((prev) => {
                    const cleanPrev = prev.trim();
                    if (!cleanPrev || cleanPrev === "See handwritten note" || cleanPrev === "Under observation") {
                      return extracted.prescription!;
                    }
                    if (!cleanPrev.includes(extracted.prescription!)) {
                      return `${cleanPrev}\n${extracted.prescription}`;
                    }
                    return prev;
                  });
                }
              }}
              fullHeight
            />
          </div>

          {/* Collapsible Options Side Panel */}
          {isSidePanelOpen && (
            <aside
              aria-label="Consultation options panel"
              className="w-72 sm:w-80 shrink-0 h-full overflow-y-auto border-l border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] p-4 space-y-5 shadow-xl lg:shadow-none absolute right-0 inset-y-0 z-30 lg:static"
            >
              <div className="flex items-center justify-between lg:hidden pb-2 border-b border-[#E8E1D5] dark:border-white/10">
                <span className="text-xs font-bold uppercase tracking-wider text-[#C5A059]">
                  Case Options
                </span>
                <button
                  type="button"
                  onClick={() => setIsSidePanelOpen(false)}
                  className="p-1 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
                  aria-label="Close options side panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1-Tap Demographic Selection */}
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7]">
                  Demographic
                </span>
                <div
                  role="group"
                  aria-label="Select patient demographic"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {(["Female", "Male", "Child"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      aria-pressed={gender === g}
                      className={`min-h-8 px-2 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${gender === g
                          ? "bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] border-transparent shadow-xs"
                          : "border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-white/5 text-[#5C6B62] dark:text-[#A3ACA7] hover:border-[#C5A059]/40"
                        }`}
                    >
                      {g === "Child" ? "Pediatric" : g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C5A059]">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Case Classification</span>
                </div>
                {renderCaseTagControls(true)}
              </div>

              <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#2DD4BF]">
                  <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Follow-up Schedule</span>
                </div>
                {renderFollowUpControls(true)}
              </div>

              {/* Clinical Prescription & Symptoms Quick Editor (Optional alongside Notepad) */}
              <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#967531] dark:text-[#E5C583]">
                  <Pill className="w-3.5 h-3.5 text-[#C5A059]" aria-hidden="true" />
                  <span>Prescription & Symptoms</span>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                    Prescription / Remedies (Optional typed)
                  </label>
                  <textarea
                    rows={2}
                    value={prescription}
                    onChange={(e) => setPrescription(e.target.value)}
                    placeholder="Optional — handwritten pad saves automatically even without typing or Refine"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#C5A059]/40 bg-white dark:bg-[#070908] text-base sm:text-xs font-mono text-[#14221B] dark:text-[#FAF8F5] resize-none focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                    Chief Complaints Summary
                  </label>
                  <textarea
                    rows={2}
                    value={chiefComplaints}
                    onChange={(e) => setChiefComplaints(e.target.value)}
                    placeholder="Optional short summary..."
                    className="w-full px-3 py-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5] resize-none focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
                  />
                </div>
              </div>

              {/* Collapsible Optional Keyboard Fields */}
              <div className="pt-3 border-t border-[#E8E1D5] dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setShowKeyboardFields((v) => !v)}
                  aria-expanded={showKeyboardFields}
                  className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <ClipboardList className="w-3.5 h-3.5 text-[#C5A059]" aria-hidden="true" />
                    <span>Optional Keyboard Fields</span>
                  </span>
                  {showKeyboardFields ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {showKeyboardFields && (
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
                        Known Allergies
                      </label>
                      <input
                        type="text"
                        value={allergies}
                        onChange={(e) => setAllergies(e.target.value)}
                        placeholder="e.g. Dust, pollens, sulfa drugs"
                        className="w-full px-3 py-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
                        className="w-full px-3 py-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
                        className="w-full px-3 py-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
                        className="w-full px-3 py-1.5 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
        {closeConfirmDialog}
      </div>
    );
  }

  // ============================================================================
  // STANDARD MANUAL FORM VIEW (Default)
  // ============================================================================
  return (
    <div onKeyDown={handleKeyDown} className="flex flex-col max-h-[92dvh] min-w-0">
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
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close modal"
          className="p-1.5 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Single-Screen Consultation Form */}
      <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 min-w-0">
        {error && (
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium">
            {error}
          </div>
        )}

        {/* 1. Quick Patient Identity Row */}
        {renderIdentityFields(false)}

        {/* Mode Switcher: Manual Form vs Notepad */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7]">
            Case Record Mode
          </span>
          {renderModeSwitcher()}
        </div>

        {/* 2. Doctor's Consultation Pad: Complaints & Symptoms */}
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] mb-1">
            Complaints, Symptoms & Modalities
          </label>
          <textarea
            rows={3}
            value={chiefComplaints}
            onChange={(e) => setChiefComplaints(e.target.value)}
            placeholder="Type symptoms as the patient speaks (onset, triggers, sensations, modalities, sleep, mental state)..."
            className="w-full p-3 rounded-xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-sm text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/50 focus:outline-none focus:ring-2 focus:ring-[#C5A059] leading-relaxed resize-y"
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
            className="w-full p-2.5 rounded-xl border border-[#C5A059]/30 bg-white dark:bg-[#070908] font-mono text-base sm:text-xs font-semibold text-[#14221B] dark:text-[#FAF8F5] placeholder-[#5C6B62]/50 focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
          />
        </div>

        {/* 4. Diagnosis & Follow-up Presets Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
          <div className="sm:col-span-6 min-w-0">{renderCaseTagControls(false)}</div>
          <div className="sm:col-span-6 min-w-0">{renderFollowUpControls(false)}</div>
        </div>

        {/* 5. Collapsible Optional Details */}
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
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#070908] text-base sm:text-xs text-[#14221B] dark:text-[#FAF8F5]"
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
              onClick={requestClose}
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
              <span>{saveLabel}</span>
            </button>
          </div>
        </div>
      </form>
      {closeConfirmDialog}
    </div>
  );
}

function PatientFormContent({
  onClose,
  onSubmit,
  initialData,
  mode,
}: {
  onClose: () => void;
  onSubmit: (formData: PatientFormData, isRevisit?: boolean) => Promise<void>;
  initialData?: PatientRecord | null;
  mode: "create" | "edit" | "revisit";
}) {
  const initialIsNotepad = Boolean(
    mode !== "revisit" &&
      (initialData?.handwrittenNote ||
        initialData?.handwrittenStrokes ||
        initialData?.activeNoteId ||
        (initialData?.handwrittenPages && initialData.handwrittenPages.length > 0))
  );
  const [noteMode, setNoteMode] = useState<"notepad" | "manual">(
    initialIsNotepad ? "notepad" : "manual"
  );
  const closeHandlerRef = useRef<() => void>(onClose);

  return (
    <Dialog.Content
      onEscapeKeyDown={(e) => {
        e.preventDefault();
        closeHandlerRef.current();
      }}
      onInteractOutside={(e) => {
        e.preventDefault();
        closeHandlerRef.current();
      }}
      className={`fixed left-1/2 top-1/2 z-[60] -translate-x-1/2 -translate-y-1/2 border border-[#E8E1D5] dark:border-[#C5A059]/30 bg-white dark:bg-[#0D1411] shadow-[0_25px_80px_-15px_rgba(0,0,0,0.5)] overflow-hidden transition-all ${noteMode === "notepad"
          ? "w-[calc(100%-0.75rem)] sm:w-[calc(100%-2rem)] h-[calc(100vh-0.75rem)] sm:h-[calc(100vh-2rem)] max-w-[1440px] rounded-2xl sm:rounded-3xl"
          : "w-[calc(100%-1.5rem)] max-w-3xl rounded-3xl"
        }`}
    >
      <PatientFormInner
        onClose={onClose}
        onSubmit={onSubmit}
        initialData={initialData}
        mode={mode}
        noteMode={noteMode}
        onModeChange={setNoteMode}
        registerCloseHandler={(fn) => {
          closeHandlerRef.current = fn;
        }}
      />
    </Dialog.Content>
  );
}

export function PatientFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  mode,
}: PatientFormModalProps) {
  const instanceKey = `${mode}-${initialData?.id || "new"}-${initialData?.updatedAt || ""}-${initialData?.activeNoteId || ""}-${initialData?.handwrittenPages?.length || 0}-${Boolean(initialData?.handwrittenNote)}-${Boolean(initialData?.handwrittenStrokes)}-${(initialData?.pastMedicalHistory || "").length}-${(initialData?.allergies || "").length}`;

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity" />
        {isOpen && (
          <PatientFormContent
            key={instanceKey}
            onClose={onClose}
            onSubmit={onSubmit}
            initialData={initialData}
            mode={mode}
          />
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
