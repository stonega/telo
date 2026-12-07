import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router";
import { More } from "reicon-react";
import { Action, Notice } from "./admin-shared.tsx";
import { ThemeSwitch } from "./theme-switch.tsx";

export function SidebarAccount({
  username,
  telegramId,
  onSignOut,
  children,
}: {
  username: string;
  telegramId?: string | null;
  onSignOut: () => Promise<void>;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { key } = useLocation();
  const initials = Array.from(username.trim())
    .slice(0, 1)
    .join("")
    .toUpperCase();

  useEffect(() => {
    void key;
    setOpen(false);
    setError("");
  }, [key]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (
        !pending &&
        event.target instanceof Node &&
        !root.current?.contains(event.target)
      )
        setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        !(event.target instanceof Node) ||
        !root.current?.contains(event.target)
      )
        return;
      event.preventDefault();
      if (!pending) {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, pending]);

  return (
    <div className="sidebar-account" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="sidebar-account-trigger dropdown-trigger"
        aria-label={`Account menu for ${username}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={pending}
        onClick={() => {
          trigger.current?.focus();
          setOpen(!open);
        }}
      >
        <span className="sidebar-avatar" aria-hidden="true">
          {initials}
        </span>
        <span className="sidebar-account-name">{username}</span>
        <More
          className="sidebar-account-more"
          size={18}
          weight="Outline"
          aria-hidden="true"
          focusable="false"
        />
      </button>
      {open && (
        <section
          id={id}
          className="sidebar-account-popup dropdown-menu"
          aria-label="Account menu"
          aria-busy={pending}
        >
          <div className="sidebar-profile">
            <span className="sidebar-avatar" aria-hidden="true">
              {initials}
            </span>
            <div className="sidebar-profile-meta">
              <strong>{username}</strong>
              {telegramId && <span>Telegram · {telegramId}</span>}
            </div>
          </div>
          {children && <div inert={pending}>{children}</div>}
          {error && <Notice error>{error}</Notice>}
          <div className="sidebar-account-actions">
            <ThemeSwitch showLabel disabled={pending} />
            <Action
              icon="logout"
              iconPosition="end"
              showLabel
              className="sidebar-sign-out"
              onError={setError}
              onClick={async () => {
                setPending(true);
                try {
                  await onSignOut();
                } finally {
                  setPending(false);
                }
              }}
            >
              Sign out
            </Action>
          </div>
        </section>
      )}
    </div>
  );
}
