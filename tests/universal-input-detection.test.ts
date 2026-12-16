import { zipSync, strToU8 } from "fflate";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { POST as analyzePost } from "@/app/api/analyze/route";
import {
  detectFileInputKind,
  detectUrlInputKind,
} from "@/lib/universal/input-detector";
import { runUniversalAnalysisPipeline } from "@/lib/orchestrator";

function makeTinyPng(): Buffer {
  const png = new PNG({ width: 8, height: 8 });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 30;
    png.data[i + 1] = 64;
    png.data[i + 2] = 175;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

describe("Universal Input Automatic Detection & 10 Validation Scenarios", () => {
  it("1. detects valid Website URLs", () => {
    const res1 = detectUrlInputKind("https://stripe.com/pricing");
    expect(res1.valid).toBe(true);
    expect(res1.kind).toBe("website");

    const res2 = detectUrlInputKind("example.com");
    expect(res2.valid).toBe(true);
    expect(res2.kind).toBe("website");
    expect(res2.normalizedUrl).toBe("https://example.com/");
  });

  it("2. automatically detects public GitHub repository URLs", () => {
    const res = detectUrlInputKind(
      "https://github.com/CODE-WITH-YASIR/AI-BASED-INSURANCE-CLAIM-FRAUD-DETECTION"
    );
    expect(res.valid).toBe(true);
    expect(res.kind).toBe("github");
    expect(res.normalizedUrl).toBe(
      "https://github.com/CODE-WITH-YASIR/AI-BASED-INSURANCE-CLAIM-FRAUD-DETECTION"
    );
  });

  it("3-5. detects ZIP, Image, and PDF inputs", () => {
    expect(detectFileInputKind("project.zip", 1024).kind).toBe("zip");
    expect(detectFileInputKind("mockup.png", 1024).kind).toBe("image");
    expect(detectFileInputKind("photo.jpg", 1024).kind).toBe("image");
    expect(detectFileInputKind("brand-book.pdf", 2048).kind).toBe("pdf");
  });

  it("6. combines multiple files (Image + CSS + Markdown) into one analysis", async () => {
    const res = await runUniversalAnalysisPipeline(
      {
        files: [
          { name: "hero.png", buffer: makeTinyPng() },
          { name: "tokens.css", buffer: Buffer.from(":root { --primary: #1D4ED8; }", "utf8") },
          { name: "README.md", buffer: Buffer.from("# Cloud Telemetry Platform\nAPI dashboard", "utf8") },
        ],
      },
      { skipSave: true }
    );
    expect(res.inputKind).toBe("combined");
    expect(res.manifest?.sourcesAnalyzed).toHaveLength(3);
    expect(res.palettes).toHaveLength(5);
  });

  it("7. combines URL + uploaded ZIP/file in one project", async () => {
    const zipBuf = Buffer.from(
      zipSync({
        "package.json": strToU8(JSON.stringify({ name: "demo-site", dependencies: { next: "15.0.0" } })),
      })
    );
    const res = await runUniversalAnalysisPipeline(
      {
        websiteUrl: "saas-telemetry",
        files: [{ name: "companion.zip", buffer: zipBuf }],
      },
      { skipSave: true }
    );
    expect(res.inputKind).toBe("combined");
    expect(res.repositoryContext?.framework).toBe("Next.js");
    expect(res.palettes).toHaveLength(5);
  });

  it("8. flags unsupported files clearly and rejects unsupported-only API uploads", async () => {
    const det = detectFileInputKind("installer.exe", 4096);
    expect(det.supported).toBe(false);
    expect(det.kind).toBe("unsupported");
    expect(det.reason).toContain("unsupported");

    const fd = new FormData();
    fd.append("files", new File([Buffer.from("MZ...")], "installer.exe", { type: "application/octet-stream" }));
    const req = new Request("http://localhost/api/analyze", { method: "POST", body: fd });
    const res = await analyzePost(req as never);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toContain("unsupported");
  });

  it("9. rejects invalid URLs, unsupported protocols, and local hosts", () => {
    expect(detectUrlInputKind("not a valid url").valid).toBe(false);
    expect(detectUrlInputKind("ftp://example.com").valid).toBe(false);
    expect(detectUrlInputKind("http://localhost:3000").valid).toBe(false);
    expect(detectUrlInputKind("justword").valid).toBe(false);
  });

  it("10. handles empty input cleanly", async () => {
    expect(detectUrlInputKind("").kind).toBe("empty");
    expect(detectUrlInputKind("").valid).toBe(false);

    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "" }),
    });
    const res = await analyzePost(req as never);
    expect(res.status).toBe(400);
  });
});
