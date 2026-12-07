import { useState } from "react";
import { IconButton } from "./icon-button.tsx";
import { readTheme, saveTheme } from "./theme.ts";

export function ThemeSwitch({ disabled = false }: { disabled?: boolean } = {}) {
  const [theme, setTheme] = useState(() => {
    const applied = document.documentElement.dataset.theme;
    return applied === "light" || applied === "dark" ? applied : readTheme();
  });
  const nextTheme = theme === "dark" ? "light" : "dark";
  return (
    <IconButton
      icon={theme === "dark" ? "sun" : "moon"}
      label={`Switch to ${nextTheme} theme`}
      disabled={disabled}
      onClick={() => {
        saveTheme(nextTheme);
        setTheme(nextTheme);
      }}
    />
  );
}
