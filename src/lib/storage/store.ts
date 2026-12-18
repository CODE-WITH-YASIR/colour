import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DEFAULT_SCORING_WEIGHTS } from "@/lib/recommendation/palette-ranker";
import type {
  FeedbackEvent,
  RecommendedPalette,
  UserSettings,
  WebsiteAnalysisResult,
  WorkspaceProject,
} from "@/types/chroma";

export interface SavedPaletteEntry {
  id: string;
  savedAt: string;
  sourceUrl: string;
  hostname: string;
  industryLabel: string;
  palette: RecommendedPalette;
}

export interface ChromaStoreData {
  analyses: WebsiteAnalysisResult[];
  projects: WorkspaceProject[];
  savedPalettes: SavedPaletteEntry[];
  feedback: FeedbackEvent[];
  settings: UserSettings;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "chroma-intelligence-data")
  : path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "chroma-store.json");
const ARTEFACTS_DIR = path.join(DATA_DIR, "artefacts");

interface CaptureArtefactRecord {
  sanitizedHtml: string;
  desktopScreenshotDataUrl?: string;
}

async function saveCaptureArtefact(id: string, artefact: CaptureArtefactRecord): Promise<void> {
  if (!artefact.sanitizedHtml && !artefact.desktopScreenshotDataUrl) return;
  await fs.mkdir(ARTEFACTS_DIR, { recursive: true });
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  await fs.writeFile(
    path.join(ARTEFACTS_DIR, `${safeId}.json`),
    JSON.stringify(artefact),
    "utf8"
  );
}

async function readCaptureArtefact(id: string): Promise<CaptureArtefactRecord | null> {
  try {
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
    const raw = await fs.readFile(path.join(ARTEFACTS_DIR, `${safeId}.json`), "utf8");
    return JSON.parse(raw) as CaptureArtefactRecord;
  } catch {
    return null;
  }
}

const DEFAULT_STORE: ChromaStoreData = {
  analyses: [],
  projects: [],
  savedPalettes: [],
  feedback: [],
  settings: {
    reasoningMode: "auto",
    preferredWeights: DEFAULT_SCORING_WEIGHTS,
    defaultThemePolarity: "auto",
    enforceStrictWcagAA: true,
  },
};

export async function readStore(): Promise<ChromaStoreData> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<ChromaStoreData>;
    return {
      analyses: Array.isArray(parsed.analyses) ? parsed.analyses : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      savedPalettes: Array.isArray(parsed.savedPalettes) ? parsed.savedPalettes : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      settings: parsed.settings
        ? { ...DEFAULT_STORE.settings, ...parsed.settings }
        : DEFAULT_STORE.settings,
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

let storeQueue: Promise<void> = Promise.resolve();

function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = storeQueue.then(fn, fn);
  storeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function writeStore(data: ChromaStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const serialized = JSON.stringify(data, null, 2);
  const tempPath = `${STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  await fs.writeFile(tempPath, serialized, "utf8");
  try {
    let renamed = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await fs.rename(tempPath, STORE_PATH);
        renamed = true;
        break;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (attempt < 2 && (code === "EPERM" || code === "EBUSY" || code === "EACCES")) {
          await new Promise((r) => setTimeout(r, 30 * (attempt + 1)));
          continue;
        }
        if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
          await fs.writeFile(STORE_PATH, serialized, "utf8");
          renamed = true;
          break;
        }
        throw err;
      }
    }
    if (!renamed) {
      await fs.writeFile(STORE_PATH, serialized, "utf8");
    }
  } finally {
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
  }
}

export async function saveAnalysisRecord(result: WebsiteAnalysisResult): Promise<void> {
  return withStoreLock(async () => {
    const store = await readStore();
    const compactResult: WebsiteAnalysisResult = {
      ...result,
      extraction: {
        ...result.extraction,
        visual: {
          ...result.extraction.visual,
          desktopScreenshotDataUrl: result.extraction.visual.desktopScreenshotDataUrl,
          mobileScreenshotDataUrl: undefined,
        },
      },
    };
    store.analyses = [
      compactResult,
      ...store.analyses.filter((a) => a.id !== result.id),
    ].slice(0, 25);
    await writeStore(store);
  });
}

export async function upsertWorkspaceProject(project: WorkspaceProject): Promise<WorkspaceProject> {
  await saveCaptureArtefact(project.id, {
    sanitizedHtml: project.analysis.recolorPreview.sanitizedHtml,
    desktopScreenshotDataUrl: project.analysis.extraction.visual.desktopScreenshotDataUrl,
  });

  return withStoreLock(async () => {
    const store = await readStore();
    const compactProject: WorkspaceProject = {
      ...project,
      updatedAt: new Date().toISOString(),
      analysis: {
        ...project.analysis,
        extraction: {
          ...project.analysis.extraction,
          visual: {
            ...project.analysis.extraction.visual,
            mobileScreenshotDataUrl: undefined,
          },
        },
      },
    };
    store.projects = [
      compactProject,
      ...store.projects.filter((p) => p.id !== project.id),
    ].slice(0, 25);
    await writeStore(store);
    return compactProject;
  });
}

export async function getWorkspaceProject(id: string): Promise<WorkspaceProject | null> {
  const store = await readStore();
  const found = store.projects.find((p) => p.id === id) ?? null;
  if (!found) return null;
  const artefact = await readCaptureArtefact(found.id);
  if (artefact && !found.analysis.recolorPreview.sanitizedHtml && artefact.sanitizedHtml) {
    return {
      ...found,
      analysis: {
        ...found.analysis,
        recolorPreview: {
          ...found.analysis.recolorPreview,
          sanitizedHtml: artefact.sanitizedHtml,
        },
        extraction: {
          ...found.analysis.extraction,
          visual: {
            ...found.analysis.extraction.visual,
            desktopScreenshotDataUrl:
              found.analysis.extraction.visual.desktopScreenshotDataUrl ??
              artefact.desktopScreenshotDataUrl,
          },
        },
      },
    };
  }
  return found;
}

export async function deleteWorkspaceProject(id: string): Promise<WorkspaceProject[]> {
  return withStoreLock(async () => {
    const store = await readStore();
    store.projects = store.projects.filter((p) => p.id !== id);
    await writeStore(store);
    return store.projects;
  });
}

export async function savePaletteEntry(entry: SavedPaletteEntry): Promise<SavedPaletteEntry[]> {
  return withStoreLock(async () => {
    const store = await readStore();
    store.savedPalettes = [
      entry,
      ...store.savedPalettes.filter((p) => p.id !== entry.id),
    ].slice(0, 60);
    await writeStore(store);
    return store.savedPalettes;
  });
}

export async function deleteSavedPalette(id: string): Promise<SavedPaletteEntry[]> {
  return withStoreLock(async () => {
    const store = await readStore();
    store.savedPalettes = store.savedPalettes.filter((p) => p.id !== id);
    await writeStore(store);
    return store.savedPalettes;
  });
}

export async function recordFeedbackEvent(event: FeedbackEvent): Promise<FeedbackEvent[]> {
  return withStoreLock(async () => {
    const store = await readStore();
    store.feedback = [event, ...store.feedback].slice(0, 200);
    await writeStore(store);
    return store.feedback;
  });
}

export async function updateSettings(next: Partial<UserSettings>): Promise<UserSettings> {
  return withStoreLock(async () => {
    const store = await readStore();
    store.settings = { ...store.settings, ...next };
    await writeStore(store);
    return store.settings;
  });
}
