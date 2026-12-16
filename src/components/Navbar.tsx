"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Clock, Compass, Layers, Moon, Settings, Sun } from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const [darkUi, setDarkUi] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("chroma-ui-theme");
    if (saved === "dark") {
      setDarkUi(true);
      document.documentElement.setAttribute("data-ui-theme", "dark");
    }
  }, []);

  const toggleUiTheme = () => {
    const next = !darkUi;
    setDarkUi(next);
    if (next) {
      document.documentElement.setAttribute("data-ui-theme", "dark");
      window.localStorage.setItem("chroma-ui-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-ui-theme");
      window.localStorage.setItem("chroma-ui-theme", "light");
    }
  };

  const navItems = [
    { href: "/", label: "Studio", icon: Layers },
    { href: "/explorer", label: "Colour Explorer", icon: Compass },
    { href: "/saved", label: "Saved Palettes", icon: Bookmark },
    { href: "/history", label: "History", icon: Clock },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <header
      className="no-print sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--chroma-surface) 88%, transparent)",
        borderColor: "var(--chroma-border)",
      }}
    >
      <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-semibold tracking-tight"
            style={{
              backgroundColor: "var(--chroma-ink)",
              color: "var(--chroma-bg)",
              borderColor: "var(--chroma-border-strong)",
            }}
          >
            C
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight">CHROMA INTELLIGENCE</span>
            <span
              className="hidden rounded px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider sm:inline-block"
              style={{
                backgroundColor: "var(--chroma-surface-subtle)",
                color: "var(--chroma-ink-muted)",
              }}
            >
              OKLCH Engine
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-1.5">
          {navItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: active ? "var(--chroma-surface-subtle)" : "transparent",
                  color: active ? "var(--chroma-ink)" : "var(--chroma-ink-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggleUiTheme}
            aria-label="Toggle studio appearance"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border transition-colors"
            style={{
              borderColor: "var(--chroma-border)",
              color: "var(--chroma-ink-secondary)",
            }}
          >
            {darkUi ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </nav>
      </div>
    </header>
  );
}
