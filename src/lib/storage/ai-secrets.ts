import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type AiProviderKind = "gemini" | "openai" | "none";

interface StoredSecrets {
  provider: AiProviderKind;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  updatedAt: string;
}

const SECRETS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "chroma-intelligence-data")
  : path.join(process.cwd(), "data");
const SECRETS_PATH = path.join(SECRETS_DIR, "chroma-secrets.json");

function maskSecret(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 6) return "••••••";
  return `••••${trimmed.slice(-4)}`;
}

async function readSecretsFile(): Promise<StoredSecrets | null> {
  try {
    const raw = await fs.readFile(SECRETS_PATH, "utf8");
    const parsed = JSON.parse(raw) as StoredSecrets;
    if (!parsed || !parsed.apiKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getActiveServerAiCredentials(): Promise<{
  provider: AiProviderKind;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  source: "user-vault" | "env" | "none";
}> {
  const vault = await readSecretsFile();
  if (vault && vault.apiKey && vault.provider !== "none") {
    return {
      provider: vault.provider,
      apiKey: vault.apiKey,
      model: vault.model,
      baseUrl: vault.baseUrl,
      source: "user-vault",
    };
  }

  if (process.env.GEMINI_API_KEY) {
    return {
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.CHROMA_LLM_MODEL,
      source: "env",
    };
  }

  if (process.env.OPENAI_API_KEY) {
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.CHROMA_LLM_MODEL,
      baseUrl: process.env.OPENAI_BASE_URL,
      source: "env",
    };
  }

  return { provider: "none", apiKey: "", source: "none" };
}

export async function getMaskedAiConfigStatus(): Promise<{
  configured: boolean;
  provider: AiProviderKind;
  maskedKey?: string;
  model?: string;
  source: "user-vault" | "env" | "none";
}> {
  const creds = await getActiveServerAiCredentials();
  if (creds.provider === "none" || !creds.apiKey) {
    return { configured: false, provider: "none", source: "none" };
  }
  return {
    configured: true,
    provider: creds.provider,
    maskedKey: maskSecret(creds.apiKey),
    model: creds.model,
    source: creds.source,
  };
}

export async function saveUserAiKey(params: {
  provider: "gemini" | "openai";
  apiKey: string;
  model?: string;
  baseUrl?: string;
}): Promise<void> {
  await fs.mkdir(SECRETS_DIR, { recursive: true });
  const payload: StoredSecrets = {
    provider: params.provider,
    apiKey: params.apiKey.trim(),
    model: params.model?.trim() || undefined,
    baseUrl: params.baseUrl?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };
  const tmp = `${SECRETS_PATH}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), "utf8");
  await fs.rename(tmp, SECRETS_PATH);
}

export async function removeUserAiKey(): Promise<void> {
  await fs.rm(SECRETS_PATH, { force: true });
}
