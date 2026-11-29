"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { IconButton } from "@/components/ui/IconButton";
import { useI18n } from "@/lib/i18n/I18nContext";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <IconButton variant="ghost" size="md" label={t("common.toggleTheme")}>
        <div className="w-[1.2rem] h-[1.2rem]" />
      </IconButton>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <IconButton
      variant="ghost"
      size="md"
      label={t("common.toggleTheme")}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative flex items-center justify-center overflow-hidden"
    >
      <div className="relative flex items-center justify-center w-full h-full">
        {isDark ? (
          <Moon className="h-[1.2rem] w-[1.2rem] transition-all" />
        ) : (
          <Sun className="h-[1.2rem] w-[1.2rem] transition-all" />
        )}
      </div>
    </IconButton>
  );
}
