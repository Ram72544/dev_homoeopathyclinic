"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { PatientRecord } from "@/lib/patient-types";

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (patientId: string) => Promise<void>;
  patient: PatientRecord | null;
}

export function DeleteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  patient,
}: DeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!patient) return null;

  async function handleDelete() {
    if (!patient) return;
    setIsDeleting(true);
    setError(null);
    try {
      await onConfirm(patient.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete record.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-red-200 dark:border-red-900/40 bg-white dark:bg-[#0D1411] p-6 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <Dialog.Title className="text-base font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
                Delete Patient Record?
              </Dialog.Title>
              <Dialog.Description className="text-xs text-[#5C6B62] dark:text-[#A3ACA7] mt-1.5 leading-relaxed">
                Are you sure you want to delete the clinical record for{" "}
                <strong className="text-[#14221B] dark:text-[#FAF8F5]">
                  {patient.fullName}
                </strong>{" "}
                ({patient.patientNo})? This will permanently erase their case history and past consultations from Firestore.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close modal"
              className="p-1 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          {error && (
            <div className="mt-4 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 text-xs">
              {error}
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2 rounded-xl border border-[#E8E1D5] dark:border-white/10 text-xs font-semibold text-[#5C6B62] dark:text-[#A3ACA7] hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 shadow-sm transition-all disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isDeleting ? "Deleting..." : "Permanently Delete"}</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
