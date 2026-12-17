import dns from "node:dns/promises";
import net from "node:net";

export interface SsrfValidationResult {
  allowed: boolean;
  normalizedUrl?: string;
  hostname?: string;
  resolvedIps?: string[];
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
  "169.254.169.254",
  "0.0.0.0",
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    value = (value << 8) + num;
  }
  return value >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const base = ipv4ToInt(baseIp);
  if (base === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, metadata, reserved, or non-routable range.
 */
export function isRestrictedIp(rawIp: string): boolean {
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) {
    ip = ip.slice(1, -1);
  }

  // Strip IPv6 zone index if present
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }

  // Handle IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith("::ffff:")) {
    const tail = ip.slice(7);
    if (net.isIPv4(tail)) {
      return isRestrictedIp(tail);
    }
    const hexMatch = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isRestrictedIp(v4);
    }
  }

  if (net.isIPv4(ip)) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    return (
      inCidr4(ipInt, "0.0.0.0", 8) || // "this" network
      inCidr4(ipInt, "10.0.0.0", 8) || // RFC1918 private
      inCidr4(ipInt, "100.64.0.0", 10) || // CGNAT RFC6598
      inCidr4(ipInt, "127.0.0.0", 8) || // Loopback
      inCidr4(ipInt, "169.254.0.0", 16) || // Link-local & cloud metadata
      inCidr4(ipInt, "172.16.0.0", 12) || // RFC1918 private
      inCidr4(ipInt, "192.0.0.0", 24) || // IETF protocol assignments
      inCidr4(ipInt, "192.0.2.0", 24) || // TEST-NET-1
      inCidr4(ipInt, "192.168.0.0", 16) || // RFC1918 private
      inCidr4(ipInt, "198.18.0.0", 15) || // Benchmarking
      inCidr4(ipInt, "198.51.100.0", 24) || // TEST-NET-2
      inCidr4(ipInt, "203.0.113.0", 24) || // TEST-NET-3
      inCidr4(ipInt, "224.0.0.0", 4) || // Multicast
      inCidr4(ipInt, "240.0.0.0", 4) // Reserved / broadcast
    );
  }

  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true; // Unspecified / loopback
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // ULA fc00::/7
    if (
      ip.startsWith("fe8") ||
      ip.startsWith("fe9") ||
      ip.startsWith("fea") ||
      ip.startsWith("feb")
    ) {
      return true; // Link-local fe80::/10
    }
    if (ip.startsWith("ff")) return true; // Multicast ff00::/8
    return false;
  }

  return true;
}

/**
 * Validates and normalizes a user-supplied URL synchronously for syntax & hostname rules,
 * without performing DNS resolution (used in fast unit tests & pre-checks).
 */
export function validatePublicUrlSyntax(rawInput: string): SsrfValidationResult {
  const trimmed = (rawInput ?? "").trim();
  if (!trimmed) {
    return { allowed: false, reason: "Please enter a website URL." };
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { allowed: false, reason: "Invalid URL format." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { allowed: false, reason: "Only HTTP and HTTPS URLs are supported." };
  }

  if (parsed.username || parsed.password) {
    return { allowed: false, reason: "URLs containing embedded credentials are not permitted." };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    return { allowed: false, reason: "URL must include a valid hostname." };
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".arpa")
  ) {
    return {
      allowed: false,
      reason: `Host "${hostname}" is blocked by SSRF security policy (local/internal hostname).`,
    };
  }

  // Strip IPv6 brackets when checking net.isIP
  const bareHost = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  if (net.isIP(bareHost) !== 0) {
    if (isRestrictedIp(bareHost)) {
      return {
        allowed: false,
        reason: `IP address "${bareHost}" is in a private, loopback, or metadata range.`,
      };
    }
  } else if (!hostname.includes(".")) {
    return {
      allowed: false,
      reason: `Single-label hostname "${hostname}" is not a public domain.`,
    };
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    hostname,
  };
}

/**
 * Full async SSRF validation including DNS resolution checks against private,
 * loopback, link-local, and cloud metadata IP ranges.
 */
export async function validatePublicUrlWithDns(rawInput: string): Promise<SsrfValidationResult> {
  const syntax = validatePublicUrlSyntax(rawInput);
  if (!syntax.allowed || !syntax.hostname || !syntax.normalizedUrl) {
    return syntax;
  }

  const bareHost =
    syntax.hostname.startsWith("[") && syntax.hostname.endsWith("]")
      ? syntax.hostname.slice(1, -1)
      : syntax.hostname;

  if (net.isIP(bareHost) !== 0) {
    return { ...syntax, resolvedIps: [bareHost] };
  }

  try {
    const records = await dns.lookup(bareHost, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      return { allowed: false, reason: `Could not resolve DNS for "${bareHost}".` };
    }

    const ips = records.map((r) => r.address);
    for (const ip of ips) {
      if (isRestrictedIp(ip)) {
        return {
          allowed: false,
          reason: `Host "${bareHost}" resolved to restricted IP "${ip}".`,
        };
      }
    }

    return {
      allowed: true,
      normalizedUrl: syntax.normalizedUrl,
      hostname: syntax.hostname,
      resolvedIps: ips,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "DNS resolution failed";
    return {
      allowed: false,
      reason: `DNS lookup failed for "${bareHost}": ${message}`,
    };
  }
}

export interface SafeFetchOptions {
  maxBytes?: number;
  maxRedirects?: number;
  timeoutMs?: number;
  accept?: string;
  userAgent?: string;
  signal?: AbortSignal;
  validateDnsFn?: (url: string) => Promise<SsrfValidationResult>;
  fetchFn?: typeof fetch;
}

export interface SafeFetchResponse {
  ok: boolean;
  status: number;
  finalUrl: string;
  contentType: string;
  text: string;
  truncated: boolean;
  bytesRead: number;
  redirectHops: number;
}

/**
 * Fetches a public URL with manual hop-by-hop redirect SSRF validation
 * and strict streaming byte limits so oversized payloads are aborted mid-stream.
 */
export async function safeExternalFetch(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResponse> {
  const maxBytes = options.maxBytes ?? 4 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 5;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const validateDns = options.validateDnsFn ?? validatePublicUrlWithDns;
  const fetchImpl = options.fetchFn ?? fetch;

  let currentUrl = rawUrl;
  let hops = 0;

  while (hops <= maxRedirects) {
    const check = await validateDns(currentUrl);
    if (!check.allowed || !check.normalizedUrl) {
      throw new Error(check.reason ?? "Target URL blocked by SSRF security policy");
    }
    currentUrl = check.normalizedUrl;

    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = options.signal
      ? AbortSignal.any([options.signal, timeoutSignal])
      : timeoutSignal;

    const res = await fetchImpl(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal: combinedSignal,
      headers: {
        "User-Agent":
          options.userAgent ??
          "Mozilla/5.0 (compatible; ChromaIntelligence/1.0)",
        Accept: options.accept ?? "text/html,application/xhtml+xml,text/css;q=0.9,*/*;q=0.5",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error(`Redirect (${res.status}) missing Location header`);
      }
      if (hops === maxRedirects) {
        throw new Error(`Exceeded maximum redirect hops (${maxRedirects})`);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      const nextSyntax = validatePublicUrlSyntax(nextUrl);
      if (!nextSyntax.allowed) {
        throw new Error(nextSyntax.reason ?? "Redirect destination rejected by SSRF policy");
      }
      currentUrl = nextUrl;
      hops += 1;
      continue;
    }

    const contentLengthHeader = res.headers.get("content-length");
    if (contentLengthHeader && Number(contentLengthHeader) > maxBytes * 2) {
      await res.body?.cancel().catch(() => undefined);
      throw new Error(`Response content-length (${contentLengthHeader} bytes) exceeds cap.`);
    }

    // Read stream incrementally respecting strict maxBytes ceiling
    const chunks: Uint8Array[] = [];
    let bytesRead = 0;
    let truncated = false;

    if (res.body) {
      const reader = res.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          const remaining = maxBytes - bytesRead;
          if (remaining <= 0) {
            truncated = true;
            await reader.cancel().catch(() => undefined);
            break;
          }
          if (value.byteLength > remaining) {
            chunks.push(value.subarray(0, remaining));
            bytesRead += remaining;
            truncated = true;
            await reader.cancel().catch(() => undefined);
            break;
          }
          chunks.push(value);
          bytesRead += value.byteLength;
        }
      } finally {
        reader.releaseLock();
      }
    } else {
      const buf = new Uint8Array(await res.arrayBuffer());
      const slice = buf.byteLength > maxBytes ? buf.subarray(0, maxBytes) : buf;
      truncated = buf.byteLength > maxBytes;
      chunks.push(slice);
      bytesRead = slice.byteLength;
    }

    const merged = new Uint8Array(bytesRead);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder("utf-8", { fatal: false }).decode(merged);

    return {
      ok: res.ok,
      status: res.status,
      finalUrl: currentUrl,
      contentType: res.headers.get("content-type") ?? "",
      text,
      truncated,
      bytesRead,
      redirectHops: hops,
    };
  }

  throw new Error("Redirect resolution terminated unexpectedly");
}
