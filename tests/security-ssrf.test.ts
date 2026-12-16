import { describe, expect, it } from "vitest";
import { isRestrictedIp, validatePublicUrlSyntax } from "@/lib/security/ssrf-guard";

describe("SSRF & URL Security Guard", () => {
  it("blocks localhost, private RFC1918, loopback, and cloud metadata endpoints", () => {
    const blocked = [
      "http://localhost:3000",
      "http://127.0.0.1/admin",
      "http://10.0.0.42",
      "http://172.16.4.1",
      "http://192.168.1.100",
      "http://169.254.169.254/latest/meta-data/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://[::1]:8080",
      "file:///etc/passwd",
      "https://user:pass@example.com",
      "http://internal-service",
    ];

    for (const url of blocked) {
      const res = validatePublicUrlSyntax(url);
      expect(res.allowed, `Expected ${url} to be blocked`).toBe(false);
    }
  });

  it("identifies restricted IPv4-mapped IPv6 and CGNAT ranges", () => {
    expect(isRestrictedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isRestrictedIp("::ffff:7f00:1")).toBe(true);
    expect(isRestrictedIp("100.64.0.1")).toBe(true);
    expect(isRestrictedIp("fe80::1")).toBe(true);
    expect(isRestrictedIp("93.184.216.34")).toBe(false);
  });

  it("allows valid public HTTPS/HTTP domains and normalizes missing scheme", () => {
    const res1 = validatePublicUrlSyntax("https://stripe.com/payments");
    expect(res1.allowed).toBe(true);
    expect(res1.hostname).toBe("stripe.com");

    const res2 = validatePublicUrlSyntax("example.com");
    expect(res2.allowed).toBe(true);
    expect(res2.normalizedUrl).toBe("https://example.com/");
  });
});
