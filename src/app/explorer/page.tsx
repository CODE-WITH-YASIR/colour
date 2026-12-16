"use client";

import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { InfiniteColourExplorer } from "@/components/studio/InfiniteColourExplorer";

export default function ColourExplorerPage() {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    try {
      const fav = window.localStorage.getItem("chroma-favorite-colors");
      const rec = window.localStorage.getItem("chroma-recent-colors");
      if (fav) setFavorites(JSON.parse(fav));
      if (rec) setRecent(JSON.parse(rec));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleFavorite = (hex: string) => {
    setFavorites((prev) => {
      const next = prev.includes(hex) ? prev.filter((c) => c !== hex) : [hex, ...prev].slice(0, 32);
      window.localStorage.setItem("chroma-favorite-colors", JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-[1380px] space-y-6 px-4 py-8 sm:px-6">
        <div>
          <span
            className="font-mono text-[11px] uppercase tracking-wider"
            style={{ color: "var(--chroma-ink-muted)" }}
          >
            Infinite Colour Intelligence Engine
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Colour Explorer & DNA Workbench
          </h1>
          <p className="mt-1 text-xs" style={{ color: "var(--chroma-ink-secondary)" }}>
            Mathematically explore OKLCH color families, search by HEX/RGB/Hue/Name, inspect Colour DNA
            variations, and discover WCAG-calibrated text and surface pairings.
          </p>
        </div>

        <InfiniteColourExplorer
          favoriteColors={favorites}
          recentColors={recent}
          onToggleFavorite={toggleFavorite}
        />
      </main>
    </div>
  );
}
