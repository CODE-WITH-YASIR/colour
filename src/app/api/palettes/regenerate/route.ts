import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validateTokensAccessibility } from "@/lib/color/accessibility";
import { buildPaletteScales } from "@/lib/color/harmony";
import { toColorCoordinates } from "@/lib/color/spaces";
import { regenerateUnlockedRoles } from "@/lib/recommendation/palette-generator";
import { scorePalette } from "@/lib/recommendation/palette-ranker";
import type { BrandIntelligence, RecommendedPalette, SemanticRoleKey, SemanticTokenSet } from "@/types/chroma";

const RegenerateSchema = z.object({
  mode: z.enum(["regenerate", "edit-role"]),
  palette: z.any(),
  brand: z.any(),
  role: z.string().optional(),
  hex: z.string().optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = RegenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  try {
    const palette = parsed.data.palette as RecommendedPalette;
    const brand = parsed.data.brand as BrandIntelligence;

    if (parsed.data.mode === "edit-role" && parsed.data.role && parsed.data.hex) {
      const role = parsed.data.role as SemanticRoleKey;
      const coords = toColorCoordinates(parsed.data.hex);
      const updatedTokens: SemanticTokenSet = {
        ...palette.tokens,
        [role]: coords,
      };
      const updated: RecommendedPalette = {
        ...palette,
        tokens: updatedTokens,
        scales: buildPaletteScales(
          updatedTokens.primary.hex,
          updatedTokens.secondary.hex,
          updatedTokens.accent.hex,
          updatedTokens.background.oklch.h,
          updatedTokens.surface.oklch.c
        ),
        accessibility: validateTokensAccessibility(updatedTokens),
      };
      updated.scores = scorePalette(updated, brand);
      return NextResponse.json({ palette: updated });
    }

    const regenerated = regenerateUnlockedRoles(palette, parsed.data.hex);
    regenerated.scores = scorePalette(regenerated, brand);
    return NextResponse.json({ palette: regenerated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update palette";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
