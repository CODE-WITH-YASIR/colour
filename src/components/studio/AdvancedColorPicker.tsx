"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Pipette, Star } from "lucide-react";
import { hsvToHex, parseCssColor, toColorCoordinates } from "@/lib/color/spaces";

interface AdvancedColorPickerProps {
  value: string;
  alpha?: number;
  recentColors?: string[];
  favoriteColors?: string[];
  onChange: (hex: string, alpha?: number) => void;
  onToggleFavorite?: (hex: string) => void;
}

declare global {
  interface Window {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
  }
}

export function AdvancedColorPicker({
  value,
  alpha = 1,
  recentColors = [],
  favoriteColors = [],
  onChange,
  onToggleFavorite,
}: AdvancedColorPickerProps) {
  const coords = useMemo(() => {
    try {
      return toColorCoordinates(value, alpha);
    } catch {
      return toColorCoordinates("#2563EB", 1);
    }
  }, [value, alpha]);

  const hsv = coords.hsv ?? { h: coords.hsl.h, s: coords.hsl.s, v: 80 };
  const [hexDraft, setHexDraft] = useState(coords.hex);
  const [inputError, setInputError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setHexDraft(coords.hex);
    setInputError(null);
  }, [coords.hex]);

  // Draw Saturation/Value spectrum canvas for current Hue
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const pureHueHex = hsvToHex(hsv.h, 100, 100);

    const hGrad = ctx.createLinearGradient(0, 0, w, 0);
    hGrad.addColorStop(0, "#FFFFFF");
    hGrad.addColorStop(1, pureHueHex);
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, w, h);

    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0, "rgba(0,0,0,0)");
    vGrad.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
  }, [hsv.h]);

  const handleCanvasPointer = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const s = Math.round((x / rect.width) * 100);
    const v = Math.round((1 - y / rect.height) * 100);
    onChange(hsvToHex(hsv.h, s, v), alpha);
  };

  const handleHexInput = (raw: string) => {
    setHexDraft(raw);
    const trimmed = raw.trim();
    const normalized = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
    if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
      setInputError(null);
      onChange(normalized.toUpperCase(), alpha);
    } else if (trimmed.length >= 6) {
      setInputError("Enter a valid 6-digit HEX (e.g. #1E3A8A)");
    } else {
      setInputError(null);
    }
  };

  const handleRgbChange = (channel: "r" | "g" | "b", val: number) => {
    const next = { ...coords.rgb, [channel]: Math.max(0, Math.min(255, Math.round(val || 0))) };
    try {
      const updated = toColorCoordinates(`rgb(${next.r}, ${next.g}, ${next.b})`);
      onChange(updated.hex, alpha);
      setInputError(null);
    } catch {
      setInputError("Invalid RGB channel");
    }
  };

  const handleHslChange = (channel: "h" | "s" | "l", val: number) => {
    const next = { ...coords.hsl, [channel]: val };
    try {
      const updated = toColorCoordinates(
        `hsl(${Math.max(0, Math.min(360, next.h))} ${Math.max(0, Math.min(100, next.s))}% ${Math.max(0, Math.min(100, next.l))}%)`
      );
      onChange(updated.hex, alpha);
      setInputError(null);
    } catch {
      setInputError("Invalid HSL value");
    }
  };

  const handleOklchChange = (channel: "l" | "c" | "h", val: number) => {
    const next = { ...coords.oklch, [channel]: val };
    try {
      const updated = toColorCoordinates({
        l: Math.max(0.02, Math.min(0.99, next.l)),
        c: Math.max(0, Math.min(0.35, next.c)),
        h: ((next.h % 360) + 360) % 360,
      });
      onChange(updated.hex, alpha);
      setInputError(null);
    } catch {
      setInputError("Invalid OKLCH coordinate");
    }
  };

  const handleEyeDropper = async () => {
    if (typeof window === "undefined" || !window.EyeDropper) return;
    try {
      const dropper = new window.EyeDropper();
      const result = await dropper.open();
      if (parseCssColor(result.sRGBHex)) {
        onChange(result.sRGBHex.toUpperCase(), alpha);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const copyHex = async () => {
    await navigator.clipboard.writeText(coords.hex);
    setCopied(true);
    setTimeout(() => setCopied(false), 1100);
  };

  const isFavorite = favoriteColors.includes(coords.hex);
  const supportsEyeDropper = typeof window !== "undefined" && Boolean(window.EyeDropper);

  return (
    <div className="space-y-3 text-xs">
      {/* Interactive SL/SV Canvas */}
      <div className="relative overflow-hidden rounded-lg border" style={{ borderColor: "var(--chroma-border-strong)" }}>
        <canvas
          ref={canvasRef}
          width={260}
          height={132}
          onClick={handleCanvasPointer}
          onMouseMove={(e) => {
            if (e.buttons === 1) handleCanvasPointer(e);
          }}
          className="block h-[132px] w-full cursor-crosshair"
        />
        <span
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: coords.hex,
          }}
        />
      </div>

      {/* Hue & Alpha Sliders */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="w-8 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
            HUE
          </span>
          <input
            type="range"
            aria-label="Hue slider"
            min={0}
            max={359}
            value={hsv.h}
            onChange={(e) => onChange(hsvToHex(Number(e.target.value), hsv.s, hsv.v), alpha)}
            className="h-2 flex-1 cursor-pointer appearance-none rounded-full"
            style={{
              background:
                "linear-gradient(to right, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)",
            }}
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="w-8 font-mono text-[10px]" style={{ color: "var(--chroma-ink-muted)" }}>
            ALPHA
          </span>
          <input
            type="range"
            aria-label="Alpha slider"
            min={0.1}
            max={1}
            step={0.05}
            value={alpha}
            onChange={(e) => onChange(coords.hex, Number(e.target.value))}
            className="h-1.5 flex-1 accent-blue-700"
          />
          <span className="w-8 text-right font-mono text-[10px] tabular-nums">
            {Math.round(alpha * 100)}%
          </span>
        </div>
      </div>

      {/* HEX + Quick Actions */}
      <div className="flex items-center gap-1.5">
        <span
          className="h-8 w-8 shrink-0 rounded-md border"
          style={{ backgroundColor: coords.hex, opacity: alpha, borderColor: "var(--chroma-border-strong)" }}
        />
        <input
          type="text"
          aria-label="HEX color input"
          value={hexDraft}
          onChange={(e) => handleHexInput(e.target.value)}
          className="h-8 w-full rounded-md border px-2 font-mono text-xs font-semibold uppercase"
          style={{
            borderColor: inputError ? "var(--chroma-danger)" : "var(--chroma-border-strong)",
            backgroundColor: "var(--chroma-surface-subtle)",
          }}
        />
        <button
          type="button"
          onClick={copyHex}
          title="Copy HEX"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
          style={{ borderColor: "var(--chroma-border)" }}
        >
          {copied ? <Check className="h-3.5 w-3.5" style={{ color: "var(--chroma-success)" }} /> : <Copy className="h-3.5 w-3.5" />}
        </button>
        {supportsEyeDropper && (
          <button
            type="button"
            onClick={handleEyeDropper}
            title="Pick color from screen"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
            style={{ borderColor: "var(--chroma-border)" }}
          >
            <Pipette className="h-3.5 w-3.5" />
          </button>
        )}
        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(coords.hex)}
            title="Favorite color"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
            style={{
              borderColor: "var(--chroma-border)",
              color: isFavorite ? "#eab308" : "var(--chroma-ink-muted)",
            }}
          >
            <Star className="h-3.5 w-3.5" fill={isFavorite ? "currentColor" : "none"} />
          </button>
        )}
      </div>

      {inputError && (
        <p className="text-[11px] font-medium" style={{ color: "var(--chroma-danger)" }}>
          {inputError}
        </p>
      )}

      {/* Synchronized RGB / HSL / OKLCH Inputs */}
      <div className="space-y-1.5 font-mono text-[10px]">
        <div className="grid grid-cols-4 items-center gap-1">
          <span style={{ color: "var(--chroma-ink-muted)" }}>RGB</span>
          {(["r", "g", "b"] as const).map((ch) => (
            <input
              key={ch}
              type="number"
              aria-label={`RGB ${ch.toUpperCase()}`}
              min={0}
              max={255}
              value={coords.rgb[ch]}
              onChange={(e) => handleRgbChange(ch, Number(e.target.value))}
              className="rounded border px-1.5 py-1 text-center tabular-nums"
              style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
            />
          ))}
        </div>

        <div className="grid grid-cols-4 items-center gap-1">
          <span style={{ color: "var(--chroma-ink-muted)" }}>HSL</span>
          <input
            type="number"
            aria-label="HSL Hue"
            min={0}
            max={360}
            value={coords.hsl.h}
            onChange={(e) => handleHslChange("h", Number(e.target.value))}
            className="rounded border px-1.5 py-1 text-center tabular-nums"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
          <input
            type="number"
            aria-label="HSL Saturation"
            min={0}
            max={100}
            value={coords.hsl.s}
            onChange={(e) => handleHslChange("s", Number(e.target.value))}
            className="rounded border px-1.5 py-1 text-center tabular-nums"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
          <input
            type="number"
            aria-label="HSL Lightness"
            min={0}
            max={100}
            value={coords.hsl.l}
            onChange={(e) => handleHslChange("l", Number(e.target.value))}
            className="rounded border px-1.5 py-1 text-center tabular-nums"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
        </div>

        <div className="grid grid-cols-4 items-center gap-1">
          <span style={{ color: "var(--chroma-ink-muted)" }}>OKLCH</span>
          <input
            type="number"
            aria-label="OKLCH Lightness"
            step={0.01}
            min={0.02}
            max={0.99}
            value={Number(coords.oklch.l.toFixed(2))}
            onChange={(e) => handleOklchChange("l", Number(e.target.value))}
            className="rounded border px-1.5 py-1 text-center tabular-nums"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
          <input
            type="number"
            aria-label="OKLCH Chroma"
            step={0.01}
            min={0}
            max={0.35}
            value={Number(coords.oklch.c.toFixed(2))}
            onChange={(e) => handleOklchChange("c", Number(e.target.value))}
            className="rounded border px-1.5 py-1 text-center tabular-nums"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
          <input
            type="number"
            aria-label="OKLCH Hue"
            min={0}
            max={360}
            value={Math.round(coords.oklch.h)}
            onChange={(e) => handleOklchChange("h", Number(e.target.value))}
            className="rounded border px-1.5 py-1 text-center tabular-nums"
            style={{ borderColor: "var(--chroma-border)", backgroundColor: "var(--chroma-surface-subtle)" }}
          />
        </div>
      </div>

      {/* Recent & Favorite Swatches */}
      {(recentColors.length > 0 || favoriteColors.length > 0) && (
        <div className="space-y-1.5 pt-1">
          {favoriteColors.length > 0 && (
            <div>
              <span className="font-mono text-[9px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
                Favorites
              </span>
              <div className="mt-1 flex flex-wrap gap-1">
                {favoriteColors.slice(0, 10).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    onClick={() => onChange(hex, alpha)}
                    className="h-5 w-5 rounded border"
                    style={{ backgroundColor: hex, borderColor: "var(--chroma-border-strong)" }}
                  />
                ))}
              </div>
            </div>
          )}
          {recentColors.length > 0 && (
            <div>
              <span className="font-mono text-[9px] uppercase" style={{ color: "var(--chroma-ink-muted)" }}>
                Recent
              </span>
              <div className="mt-1 flex flex-wrap gap-1">
                {recentColors.slice(0, 10).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    onClick={() => onChange(hex, alpha)}
                    className="h-5 w-5 rounded border"
                    style={{ backgroundColor: hex, borderColor: "var(--chroma-border-strong)" }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
