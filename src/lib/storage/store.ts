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

export async function writeStore(data: ChromaStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tempPath, STORE_PATH);
}

export async function saveAnalysisRecord(result: WebsiteAnalysisResult): Promise<void> {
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
}

export async function upsertWorkspaceProject(project: WorkspaceProject): Promise<WorkspaceProject> {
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
}

export async function getWorkspaceProject(id: string): Promise<WorkspaceProject | null> {
  const store = await readStore();
  return store.projects.find((p) => p.id === id) ?? null;
}

export async function deleteWorkspaceProject(id: string): Promise<WorkspaceProject[]> {
  const store = await readStore();
  store.projects = store.projects.filter((p) => p.id !== id);
  await writeStore(store);
  return store.projects;
}

export async function savePaletteEntry(entry: SavedPaletteEntry): Promise<SavedPaletteEntry[]> {
  const store = await readStore();
  store.savedPalettes = [
    entry,
    ...store.savedPalettes.filter((p) => p.id !== entry.id),
  ].slice(0, 60);
  await writeStore(store);
  return store.savedPalettes;
}

export async function deleteSavedPalette(id: string): Promise<SavedPaletteEntry[]> {
  const store = await readStore();
  store.savedPalettes = store.savedPalettes.filter((p) => p.id !== id);
  await writeStore(store);
  return store.savedPalettes;
}

export async function recordFeedbackEvent(event: FeedbackEvent): Promise<FeedbackEvent[]> {
  const store = await readStore();
  store.feedback = [event, ...store.feedback].slice(0, 200);
  await writeStore(store);
  return store.feedback;
}

export async function updateSettings(next: Partial<UserSettings>): Promise<UserSettings> {
  const store = await readStore();
  store.settings = { ...store.settings, ...next };
  await writeStore(store);
  return store.settings;
}
