export type DetectedUrlKind = "empty" | "github" | "website" | "invalid";

export interface UrlDetectionResult {
  kind: DetectedUrlKind;
  valid: boolean;
  normalizedUrl?: string;
  label: string;
  reason?: string;
}

export type DetectedFileKind =
  | "zip"
  | "image"
  | "svg"
  | "pdf"
  | "code"
  | "document"
  | "unsupported";

export interface FileDetectionResult {
  fileName: string;
  extension: string;
  kind: DetectedFileKind;
  supported: boolean;
  label: string;
  reason?: string;
}

export const SUPPORTED_FILE_EXTENSIONS = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "svg",
  "pdf",
  "zip",
  "txt",
  "md",
  "html",
  "htm",
  "css",
  "scss",
  "json",
  "ts",
  "tsx",
  "js",
  "jsx",
] as const;

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

const BLOCKED_LOCAL_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "127.0.0.1",
  "0.0.0.0",
  "169.254.169.254",
  "metadata.google.internal",
]);

/**
 * Automatically detects whether a pasted URL is a public GitHub repository,
 * a public website URL, or an invalid/blocked input.
 */
export function detectUrlInputKind(rawInput: string): UrlDetectionResult {
  const trimmed = (rawInput ?? "").trim();
  if (!trimmed) {
    return { kind: "empty", valid: false, label: "Empty" };
  }

  if (/\s/.test(trimmed)) {
    return {
      kind: "invalid",
      valid: false,
      label: "Invalid URL",
      reason: "URL cannot contain spaces.",
    };
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return {
      kind: "invalid",
      valid: false,
      label: "Unsupported Protocol",
      reason: "Only public HTTP and HTTPS URLs are supported.",
    };
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return {
      kind: "invalid",
      valid: false,
      label: "Invalid URL",
      reason: "Enter a valid website or GitHub repository URL.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      kind: "invalid",
      valid: false,
      label: "Blocked URL",
      reason: "URLs with embedded credentials are not permitted.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    !host.includes(".") ||
    BLOCKED_LOCAL_HOSTS.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal")
  ) {
    return {
      kind: "invalid",
      valid: false,
      label: "Invalid or Local Host",
      reason: "Enter a publicly reachable domain (localhost and internal hosts are blocked).",
    };
  }

  if (host === "github.com" || host === "www.github.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2 && !["topics", "explore", "settings", "orgs", "features"].includes(parts[0])) {
      const repoName = parts[1].replace(/\.git$/i, "");
      return {
        kind: "github",
        valid: true,
        normalizedUrl: `https://github.com/${parts[0]}/${repoName}`,
        label: `GitHub Repo (${parts[0]}/${repoName})`,
      };
    }
  }

  return {
    kind: "website",
    valid: true,
    normalizedUrl: parsed.toString(),
    label: `Website (${host})`,
  };
}

/**
 * Automatically detects the input type and support status of a file by extension and size.
 */
export function detectFileInputKind(fileName: string, sizeBytes: number): FileDetectionResult {
  const ext = (fileName.split(".").pop() ?? "").toLowerCase();

  if (sizeBytes <= 0) {
    return {
      fileName,
      extension: ext,
      kind: "unsupported",
      supported: false,
      label: "Empty file",
      reason: `"${fileName}" is empty (0 bytes).`,
    };
  }

  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    return {
      fileName,
      extension: ext,
      kind: "unsupported",
      supported: false,
      label: "Exceeds 10 MB limit",
      reason: `"${fileName}" exceeds the 10 MB per-file safety limit.`,
    };
  }

  if (ext === "zip") {
    return { fileName, extension: ext, kind: "zip", supported: true, label: "ZIP Repository" };
  }
  if (ext === "svg") {
    return { fileName, extension: ext, kind: "svg", supported: true, label: "SVG Vector" };
  }
  if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
    return { fileName, extension: ext, kind: "image", supported: true, label: `${ext.toUpperCase()} Image` };
  }
  if (ext === "pdf") {
    return { fileName, extension: ext, kind: "pdf", supported: true, label: "PDF Document" };
  }
  if (["html", "htm", "css", "scss", "json", "ts", "tsx", "js", "jsx"].includes(ext)) {
    return { fileName, extension: ext, kind: "code", supported: true, label: `${ext.toUpperCase()} Code` };
  }
  if (["txt", "md"].includes(ext)) {
    return { fileName, extension: ext, kind: "document", supported: true, label: `${ext.toUpperCase()} Text` };
  }

  return {
    fileName,
    extension: ext,
    kind: "unsupported",
    supported: false,
    label: "Unsupported Format",
    reason: `".${ext || "unknown"}" is unsupported. Supported: PNG, JPG, JPEG, WEBP, SVG, PDF, ZIP, HTML, CSS, SCSS, JSON, TS, TSX, JS, JSX, MD, TXT.`,
  };
}
