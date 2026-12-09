import fs from "node:fs";
import path from "node:path";

/**
 * Loads credentials from local YAML files if present.
 * Looks for `credentials.local.yaml` or `config.local.yaml` in project root.
 * These files are strictly ignored by .gitignore and will never be committed or publicly exposed.
 */
function loadLocalYamlCredentials(): void {
  if (typeof window !== "undefined") return;

  const candidateFiles = [
    path.join(process.cwd(), "credentials.local.yaml"),
    path.join(process.cwd(), "credentials.local.yml"),
    path.join(process.cwd(), "config.local.yaml"),
    path.join(process.cwd(), "config.local.yml"),
  ];

  for (const filePath of candidateFiles) {
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, "utf8");
        for (const rawLine of content.split("\n")) {
          const trimmed = rawLine.trim();
          if (!trimmed || trimmed.startsWith("#")) continue;

          const colonIdx = trimmed.indexOf(":");
          if (colonIdx > 0) {
            const key = trimmed.slice(0, colonIdx).trim();
            let value = trimmed.slice(colonIdx + 1).trim();

            // Strip surrounding quotes if present
            if (
              (value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'"))
            ) {
              value = value.slice(1, -1);
            }

            // Only populate if not already set by system/env.local
            if (key && !process.env[key]) {
              process.env[key] = value;
            }
          }
        }
      } catch (err) {
        console.warn(`[env-config] Warning reading ${filePath}:`, err);
      }
    }
  }
}

// Automatically execute on server startup
loadLocalYamlCredentials();

/**
 * Centralized, validated environment credentials reader.
 * Strictly enforces that private secrets (Telegram, Admin password) are never exposed.
 */
export const envConfig = {
  // Telegram Bot Notifications
  get telegram() {
    loadLocalYamlCredentials();
    return {
      botToken: process.env.TELEGRAM_BOT_TOKEN || "",
      chatId: process.env.TELEGRAM_CHAT_ID || "",
      isConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
    };
  },

  // Admin Portal Authentication
  get admin() {
    loadLocalYamlCredentials();
    return {
      password: process.env.ADMIN_PASSWORD || "",
      secret: process.env.ADMIN_SECRET || "",
      isConfigured: Boolean(process.env.ADMIN_PASSWORD),
    };
  },

  // Google Firebase Cloud Firestore
  get firebase() {
    return {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
      isConfigured: Boolean(
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
        process.env.NEXT_PUBLIC_FIREBASE_API_KEY
      ),
    };
  },
};
