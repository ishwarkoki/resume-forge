import { BookOpen, Monitor, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { LogoMark } from "@/components/Logo.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tooltip } from "@/components/ui/tooltip.tsx";
import { useSettings, type Theme } from "@/stores/settings.ts";
import { ClearDataDialog } from "./ClearDataDialog.tsx";

const NEXT_THEME: Readonly<Record<Theme, Theme>> = {
  system: "light",
  light: "dark",
  dark: "system",
};
const THEME_ICON = { system: Monitor, light: Sun, dark: Moon } as const;

function ThemeToggle() {
  const theme = useSettings((s) => s.theme);
  const setTheme = useSettings((s) => s.setTheme);
  const Icon = THEME_ICON[theme];
  return (
    <Tooltip content={`Theme: ${theme}`}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Theme: ${theme}. Switch to ${NEXT_THEME[theme]}`}
        onClick={() => {
          setTheme(NEXT_THEME[theme]);
        }}
      >
        <Icon className="size-4" aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}

const iconLink =
  "inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50";

/**
 * Three zones on a grid: brand | steps | actions. The outer zones share equal width, so the
 * steps sit on the page's true centre. Below `md` the steps drop to their own full-width row.
 */
export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-slate-50/85 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80">
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 md:min-h-16 md:grid-cols-[1fr_auto_1fr] md:py-0">
        <Link
          to="/"
          className="group flex items-center gap-2.5 justify-self-start rounded-lg font-display text-lg font-extrabold tracking-tight"
        >
          <LogoMark className="size-8" />
          Resume Forge
        </Link>
        {children && (
          <div className="order-3 col-span-2 justify-self-center md:order-none md:col-span-1">
            {children}
          </div>
        )}
        <div className="flex items-center gap-0.5 justify-self-end md:col-start-3">
          <Link to="/guide" className={iconLink}>
            <BookOpen className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">Key guide</span>
            <span className="sr-only lg:hidden">Key guide</span>
          </Link>
          <ThemeToggle />
          <ClearDataDialog />
        </div>
      </div>
    </header>
  );
}
