"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";

export default function ThemeToggle({ compact = false, className = "" }) {
  const { isNight, toggleTheme } = useTheme();
  const label = isNight ? "Light" : "Night";
  const tooltip = isNight ? "Switch to Light View" : "Switch to Night View";

  return (
    <button
      type="button"
      className={`floxa-theme-toggle ${isNight ? "is-night" : "is-light"} ${compact ? "is-compact" : ""} ${className}`.trim()}
      onClick={toggleTheme}
      aria-pressed={isNight}
      aria-label={tooltip}
      title={tooltip}
    >
      {isNight ? <Sun size={14} strokeWidth={2.2} /> : <Moon size={14} strokeWidth={2.2} />}
      <span>{label}</span>
    </button>
  );
}
