import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";
import { cn } from "./ui";

export default function ThemeToggle({ className }) {
  const { isDark, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={cn(
        "relative grid h-10 w-10 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] transition-transform hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[2px_2px_0_var(--shadow-color)]",
        className,
      )}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
