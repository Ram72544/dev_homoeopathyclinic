"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Database,
  CheckCircle2,
  AlertCircle,
  UploadCloud,
  Shield,
  Sparkles,
  X,
  Code2,
} from "lucide-react";
import { PatientRecord } from "@/lib/patient-types";
import { isFirebaseConfigured, firebaseConfig } from "@/lib/firebase";
import { uploadRecordsToFirestore } from "@/lib/patient-service";
import { RefreshCw, ExternalLink } from "lucide-react";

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
  const isConfigured = isFirebaseConfigured();
  const [isUploading, setIsUploading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const isDatabaseMissing =
    firestoreError &&
    (firestoreError.includes("Cloud Firestore API has not been used") ||
      firestoreError.includes("disabled"));

  const isPermissionDenied =
    firestoreError &&
    (firestoreError.includes("permission-denied") ||
      firestoreError.includes("insufficient permissions"));

  async function handleSyncToFirestore() {
    setIsUploading(true);
    setSyncStatus(null);
    setSyncError(null);
    try {
      const res = await uploadRecordsToFirestore(patients);
      setSyncStatus(`Successfully uploaded ${res.count} patient records to Firestore collection "patients"!`);
      onSyncComplete();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Failed to sync to Firestore.");
    } finally {
      setIsUploading(false);
    }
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
                  Google Cloud Firebase Firestore Status
                </Dialog.Title>
                <Dialog.Description className="text-xs text-[#5C6B62] dark:text-[#A3ACA7]">
                  Project: <code className="font-mono font-bold text-[#C5A059]">{firebaseConfig.projectId || "Not configured"}</code> • Free Spark Tier
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close className="p-1 rounded-lg text-[#5C6B62] hover:text-[#14221B]">
              <X className="w-5 h-5" />
            </Dialog.Close>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-[#14221B] dark:text-[#FAF8F5]">
            {/* Connection Status Banner */}
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                isFirestoreLive
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200"
              }`}
            >
              {isFirestoreLive ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5 flex-1">
                <div className="font-bold text-sm flex items-center justify-between">
                  <span>
                    {isFirestoreLive
                      ? "🟢 Cloud Firestore Live Sync Active"
                      : "🟡 Local Safe Storage Active (Firestore Needs Setup)"}
                  </span>
                  {onRetry && !isFirestoreLive && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Re-test</span>
                    </button>
                  )}
                </div>
                <p className="leading-relaxed opacity-90">
                  {isFirestoreLive
                    ? `Successfully connected to Google Cloud Project "${firebaseConfig.projectId}". All patient consultations are saved directly in your cloud database.`
                    : isDatabaseMissing
                    ? `The Firestore database has NOT been created yet in your Google Firebase project ("${firebaseConfig.projectId}"). Click the button below to create it.`
                    : isPermissionDenied
                    ? `The database exists, but Google Firestore Security Rules are blocking access. You need to publish the rules allowing read/write on the "patients" collection.`
                    : "The dashboard is running securely with local persistence while waiting for Firestore to be initialized."}
                </p>

                {!isFirestoreLive && (
                  <div className="pt-2">
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D2820] dark:bg-[#C5A059] text-white dark:text-[#08170F] font-semibold text-xs hover:opacity-90 transition-opacity"
                    >
                      <span>
                        {isDatabaseMissing
                          ? "Open Firebase Console & Click 'Create Database'"
                          : "Open Firebase Console & Publish Rules"}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Spark Tier Allowance Breakdown */}
            <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#070908] space-y-2">
              <div className="flex items-center gap-2 font-bold text-[#C5A059] uppercase tracking-wider text-[11px]">
                <Sparkles className="w-4 h-4" />
                <span>Firebase Free Spark Tier Quota (100% Free Forever)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0D1411] border border-[#E8E1D5] dark:border-white/5">
                  <div className="text-[10px] text-[#5C6B62]">Reads / Day</div>
                  <div className="font-bold text-sm text-[#0E7C7B]">50,000 free</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0D1411] border border-[#E8E1D5] dark:border-white/5">
                  <div className="text-[10px] text-[#5C6B62]">Writes / Day</div>
                  <div className="font-bold text-sm text-[#0E7C7B]">20,000 free</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0D1411] border border-[#E8E1D5] dark:border-white/5">
                  <div className="text-[10px] text-[#5C6B62]">Deletes / Day</div>
                  <div className="font-bold text-sm text-[#0E7C7B]">20,000 free</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#0D1411] border border-[#E8E1D5] dark:border-white/5">
                  <div className="text-[10px] text-[#5C6B62]">Stored Data</div>
                  <div className="font-bold text-sm text-[#0E7C7B]">1 GiB free</div>
                </div>
              </div>
            </div>

            {/* Firestore Security Rules Info */}
            <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B] space-y-2">
              <div className="flex items-center gap-2 font-bold text-[#14221B] dark:text-[#FAF8F5]">
                <Shield className="w-4 h-4 text-[#0E7C7B]" />
                <span>Firestore Security Rules Configured</span>
              </div>
              <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] leading-relaxed">
                A custom, audited <code className="font-mono text-[#C5A059]">firestore.rules</code> file has been generated in your repository. It enforces:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] pl-1">
                <li>Strict denial of unauthenticated public access.</li>
                <li>Write/read access restricted strictly to authenticated clinical staff.</li>
                <li>String length and payload limits to guard against DoS/resource exhaustion.</li>
              </ul>
            </div>

            {/* How to add Firebase keys guide */}
            {!isConfigured && (
              <div className="p-4 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white dark:bg-[#090D0B] space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#14221B] dark:text-[#FAF8F5]">
                  <Code2 className="w-4 h-4 text-[#C5A059]" />
                  <span>How to connect your Firebase Project in 2 minutes</span>
                </div>
                <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                  1. Visit <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer" className="text-[#0E7C7B] underline">console.firebase.google.com</a> and create a free project on the Spark plan.
                </p>
                <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                  2. Create a Cloud Firestore database in Production mode.
                </p>
                <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
                  3. In Project settings &gt; General &gt; Your apps &gt; Web, copy the config and paste into <code className="font-mono text-[#C5A059]">.env.local</code>:
                </p>
                <pre className="p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-[#070908] border border-[#E8E1D5] dark:border-white/10 font-mono text-[10px] text-[#5C6B62] dark:text-[#A3ACA7] overflow-x-auto">
{`NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789012
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789012:web:abcdef`}
                </pre>
              </div>
            )}

            {/* Sync Feedback */}
            {syncStatus && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{syncStatus}</span>
              </div>
            )}
            {syncError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{syncError}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex items-center justify-between">
            <span className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7]">
              {patients.length} records ready for sync
            </span>

            <div className="flex items-center gap-2">
              {isConfigured && (
                <button
                  type="button"
                  onClick={handleSyncToFirestore}
                  disabled={isUploading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E7C7B] text-white text-xs font-semibold hover:bg-[#0E7C7B]/90 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>{isUploading ? "Uploading..." : "Upload All to Firestore"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#0D2820] text-white dark:bg-white dark:text-[#08170F] text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
