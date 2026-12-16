import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteSavedPalette,
  readStore,
  recordFeedbackEvent,
  savePaletteEntry,
  updateSettings,
} from "@/lib/storage/store";

const StoreActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save-palette"),
    sourceUrl: z.string(),
    hostname: z.string(),
    industryLabel: z.string(),
    palette: z.any(),
  }),
  z.object({
    action: z.literal("delete-saved"),
    id: z.string(),
  }),
  z.object({
    action: z.literal("feedback"),
    analysisId: z.string(),
    paletteId: z.string(),
    signal: z.enum(["like", "reject", "select", "save", "lock", "edit"]),
    harmony: z.any().optional(),
    primaryHue: z.number().optional(),
  }),
  z.object({
    action: z.literal("update-settings"),
    settings: z.any(),
  }),
]);

export async function GET() {
  const store = await readStore();
  return NextResponse.json(store);
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = StoreActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid store action" }, { status: 400 });
  }

  const data = parsed.data;
  if (data.action === "save-palette") {
    const savedPalettes = await savePaletteEntry({
      id: `${data.hostname}-${data.palette.id}-${Date.now()}`,
      savedAt: new Date().toISOString(),
      sourceUrl: data.sourceUrl,
      hostname: data.hostname,
      industryLabel: data.industryLabel,
      palette: data.palette,
    });
    return NextResponse.json({ savedPalettes });
  }

  if (data.action === "delete-saved") {
    const savedPalettes = await deleteSavedPalette(data.id);
    return NextResponse.json({ savedPalettes });
  }

  if (data.action === "feedback") {
    const feedback = await recordFeedbackEvent({
      id: crypto.randomUUID(),
      analysisId: data.analysisId,
      paletteId: data.paletteId,
      signal: data.signal,
      harmony: data.harmony,
      primaryHue: data.primaryHue,
      timestamp: new Date().toISOString(),
    });
    return NextResponse.json({ feedback });
  }

  if (data.action === "update-settings") {
    const settings = await updateSettings(data.settings);
    return NextResponse.json({ settings });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
