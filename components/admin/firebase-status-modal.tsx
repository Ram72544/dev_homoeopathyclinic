"use client";

import * as Dialog from "@radix-ui/react-dialog";
import {
  Database,
  CheckCircle2,
  Shield,
  Sparkles,
  X,
  Code2,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { PatientRecord } from "@/lib/patient-types";

interface FirebaseStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  patients: PatientRecord[];
  onSyncComplete: () => void;
  isFirestoreLive: boolean;
  firestoreError?: string | null;
  onRetry?: () => void;
}

export function FirebaseStatusModal({
  isOpen,
  onClose,
  patients,
  onSyncComplete,
  isFirestoreLive,
  firestoreError,
  onRetry,
}: FirebaseStatusModalProps) {
  function handleRefresh() {
    if (onRetry) {
      onRetry();
      return;
    }
    onSyncComplete();
  }
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] flex flex-col rounded-3xl border border-[#E8E1D5] dark:border-[#C5A059]/30 bg-white dark:bg-[#0D1411] shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B]">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#0E7C7B]/10 text-[#0E7C7B]">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <Dialog.Title className="text-base font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
                  Zero-Trust Clinical Storage Status
                </Dialog.Title>
                <Dialog.Description className="text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  Server-Side Encrypted Storage • Free Spark Tier Compatible
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close
              aria-label="Close modal"
              className="p-1 rounded-lg text-[#5C6B62] hover:text-[#14221B] dark:hover:text-[#FAF8F5] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </Dialog.Close>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-[#14221B] dark:text-[#FAF8F5]">
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                isFirestoreLive
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                  : "bg-[#FAF8F5] dark:bg-white/[0.04] border-[#E8E1D5] dark:border-white/10"
              }`}
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 flex-1">
                <div className="font-bold text-sm flex items-center justify-between">
                  <span>
                    {isFirestoreLive
                      ? "Server-Side Cloud Firestore Sync Active"
                      : "Server-Side Encrypted Storage Active"}
                  </span>
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-[11px] font-medium transition-opacity hover:opacity-90 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Refresh</span>
                  </button>
                </div>
                <p className="leading-relaxed opacity-90">
                  {isFirestoreLive
                    ? "All patient records are encrypted with AES-256-GCM on the server and synced over authenticated service-account credentials to Cloud Firestore."
                    : "Direct browser-to-Firestore access is disabled for zero-trust patient privacy. Add FIREBASE_SERVICE_ACCOUNT_JSON to server environment variables to enable encrypted Cloud Firestore persistence."}
                </p>
              </div>
            </div>

            {firestoreError && (
              <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-xs">Firestore Sync Warning</div>
                  <p className="text-[11px] leading-relaxed">{firestoreError}</p>
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] space-y-2">
              <div className="flex items-center gap-2 font-bold text-[#C5A059] uppercase tracking-wider text-[11px]">
                <Sparkles className="w-4 h-4" />
                <span>Security Architecture Highlights</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] pl-1">
                <li>
                  <code className="font-mono text-[#C5A059]">firestore.rules</code> locks all client SDK access (`allow read, write: if false;`).
                </li>
                <li>Sensitive patient complaints, diagnoses, prescriptions & handwritten notes are encrypted at rest (`AES-256-GCM`).</li>
                <li>List views fetch projected summaries only; full histories load lazily per opened chart.</li>
              </ul>
            </div>

            {!isFirestoreLive && (
              <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B] space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#14221B] dark:text-[#FAF8F5]">
                  <Code2 className="w-4 h-4 text-[#C5A059]" />
                  <span>Enable Server-Side Cloud Firestore Sync</span>
                </div>
                <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                  In <a href="https://console.firebase.google.com" target="_blank" rel="noopener noreferrer" className="text-[#0E7C7B] underline">Firebase Console</a> → Project Settings → Service Accounts, generate a private key JSON and save it as a Secret environment variable <code className="font-mono text-[#C5A059]">FIREBASE_SERVICE_ACCOUNT_JSON</code> on Vercel.
                </p>
              </div>
            )}

            <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B] space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[#14221B] dark:text-[#FAF8F5]">
                <Shield className="w-4 h-4 text-[#0E7C7B]" />
                <span>Active Records</span>
              </div>
              <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                {patients.length} patient records indexed in the current clinical view.
              </p>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex items-center justify-end">
            <Dialog.Close className="px-4 py-2 rounded-xl bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] text-xs font-semibold cursor-pointer">
              Close
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
