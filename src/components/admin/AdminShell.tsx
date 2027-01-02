"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

const icon = {
  width: 19, height: 19, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false,
} as const;
export const AdminIcons = {
  overview: <svg {...icon}><path d="M4 11.5 12 4l8 7.5" /><path d="M6 10v10h12V10" /></svg>,
  bookings: <svg {...icon}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  services: <svg {...icon}><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.5 7.5 20 19M8.5 16.5 20 5" /></svg>,
  availability: <svg {...icon}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  notifications: <svg {...icon}><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9Z" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></svg>,
  eye: <svg {...icon}><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></svg>,
  exit: <svg {...icon}><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" /><path d="m16 17 5-5-5-5M21 12H9" /></svg>,
  wallet: <svg {...icon}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16.5 15h.01" /></svg>,
  sparkle: <svg {...icon}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /></svg>,
};

const SECTIONS = [
  { id: "overview", label: "Overview", icon: AdminIcons.overview },
  { id: "bookings", label: "Bookings", icon: AdminIcons.bookings },
  { id: "services", label: "Services & pricing", icon: AdminIcons.services },
  { id: "availability", label: "Availability", icon: AdminIcons.availability },
  { id: "notifications", label: "Notifications", icon: AdminIcons.notifications },
];

/**
 * Separate admin chrome. The public header/footer never render here, so
 * admin navigation stays inside the dashboard. "View website" is the one
 * deliberate door back to the customer site.
 */
export default function AdminShell({ demo, children }: { demo?: boolean; children: ReactNode }) {
  const router = useRouter();
  const [active, setActive] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      let current = "overview";
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= 180) current = s.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function signOut() {
    sessionStorage.removeItem("adminAccessToken");
    document.cookie = "demo_admin=; path=/; max-age=0; samesite=lax";
    router.push("/admin/login");
  }
  const nav = (
    <nav aria-label="Studio admin">
      <ul className="admin-nav">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className={active === s.id ? "active" : ""}
              aria-current={active === s.id ? "true" : undefined}
              onClick={() => { setActive(s.id); setMenuOpen(false); }}>
              {s.icon}<span>{s.label}</span>
            </a>
          </li>
        ))}
      </ul>
      <div className="admin-nav-foot">
        <Link href="/" target="_blank" rel="noreferrer">{AdminIcons.eye}<span>View website</span></Link>
        <button type="button" onClick={signOut}>{AdminIcons.exit}<span>{demo ? "Exit demo" : "Sign out"}</span></button>
      </div>
    </nav>
  );

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="admin-brand-name">Tiffe</span>
          <span className="admin-brand-sub">Studio Admin</span>
          {demo && <span className="admin-demo-badge">Demo data</span>}
        </div>
        {nav}
        <p className="admin-sidebar-note">Hair &amp; makeup, composed. The business side of the studio, in one place.</p>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-brand compact">
            <span className="admin-brand-name">Tiffe</span>
            <span className="admin-brand-sub">Studio Admin</span>
            {demo && <span className="admin-demo-badge">Demo</span>}
          </div>
          <button type="button" className="menu-btn" aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close admin menu" : "Open admin menu"}
            onClick={() => setMenuOpen(!menuOpen)}>
            <span className={`menu-btn-lines ${menuOpen ? "open" : ""}`} aria-hidden="true"><span /><span /><span /></span>
          </button>
        </header>
        {menuOpen && <div className="admin-mobile-menu">{nav}</div>}
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
