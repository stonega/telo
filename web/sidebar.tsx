import { type ReactNode, useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import type { IconComponent } from "reicon-react";
import { IconButton } from "./icon-button.tsx";
import { Modal } from "./modal.tsx";

export function SidebarItem({
  to,
  icon: Icon,
  forceActive,
  children,
}: {
  to: string;
  icon: IconComponent;
  forceActive?: boolean;
  children: string;
}) {
  const content = (
    <>
      <Icon
        className="sidebar-link-icon"
        size={18}
        weight="Outline"
        aria-hidden="true"
        focusable="false"
      />
      <span>{children}</span>
    </>
  );
  return forceActive ? (
    <Link to={to} className="active" aria-current="page">
      {content}
    </Link>
  ) : (
    <NavLink to={to}>{content}</NavLink>
  );
}

/** Keep a single navigation tree, using the shared modal focus boundary on mobile. */
export function Sidebar({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [mobile, setMobile] = useState(
    () => window.matchMedia("(max-width: 800px)").matches,
  );
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => {
    const query = window.matchMedia("(max-width: 800px)");
    const changed = () => {
      setMobile(query.matches);
      setOpen(false);
    };
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    void location.key;
    void enabled;
    setOpen(false);
  }, [location.key, enabled]);
  if (!enabled || !mobile) return <aside>{children}</aside>;
  return (
    <>
      <header className="mobile-header">
        <IconButton
          icon="menu"
          label="Open navigation"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        />
        <span className="mobile-brand">
          <img
            className="mobile-brand-mark"
            src="/assets/telo-mark.svg"
            width="26"
            height="26"
            alt=""
          />
          Telo
        </span>
      </header>
      {open && (
        <Modal
          title="Navigation"
          presentation="sheet"
          onClose={() => setOpen(false)}
        >
          <aside>{children}</aside>
        </Modal>
      )}
    </>
  );
}
