"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BUSINESS } from "@/data/catalogue";

const SERVICE_LINKS = [
  { href: "/services/hair", name: "Hair", detail: "Braids, silk press and styling" },
  { href: "/services/makeup", name: "Makeup", detail: "Soft glam to full bridal" },
  { href: "/services", name: "All services", detail: "Browse both menus" },
] as const;

const NAV_LINKS = [
  { href: "/about", name: "About" },
  { href: "/gallery", name: "Gallery" },
  { href: "/my-booking", name: "My Booking" },
] as const;

function ChevronIcon() {
  return (
    <svg className="nav-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="m5 9 7 7 7-7" />
    </svg>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [servicesOpen, setServicesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const servicesRef = useRef<HTMLDivElement>(null);
  const servicesButtonRef = useRef<HTMLButtonElement>(null);

  const servicesActive = pathname.startsWith("/services");
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  /* Close menus whenever the route changes. */
  useEffect(() => {
    setServicesOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  /* Escape closes menus; clicking outside closes the dropdown. */
  useEffect(() => {
    if (!servicesOpen && !menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (servicesOpen) {
        setServicesOpen(false);
        servicesButtonRef.current?.focus();
      }
      setMenuOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (servicesOpen && servicesRef.current && !servicesRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [servicesOpen, menuOpen]);

  return (
    <header className="site-header">
      <div className="wrap header-bar">
        <Link href="/" className="logo" aria-label={`${BUSINESS.name} home`}>
          <span className="name">Tiffe</span>
          <span className="sub">Beauty Studio</span>
        </Link>

        <nav className="main-nav" aria-label="Main">
          <div
            className="nav-dropdown"
            ref={servicesRef}
            onMouseEnter={() => setServicesOpen(true)}
            onMouseLeave={() => setServicesOpen(false)}
          >
            <button
              ref={servicesButtonRef}
              type="button"
              className={`nav-link nav-dropdown-btn${servicesActive ? " active" : ""}`}
              aria-haspopup="true"
              aria-expanded={servicesOpen}
              aria-current={servicesActive ? "page" : undefined}
              onClick={() => setServicesOpen((open) => !open)}
            >
              Services <ChevronIcon />
            </button>
            {servicesOpen && (
              <div className="nav-menu" role="menu" aria-label="Services">
                {SERVICE_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    role="menuitem"
                    className={`nav-menu-item${isActive(link.href) && link.href !== "/services" ? " active" : ""}`}
                    onClick={() => setServicesOpen(false)}
                  >
                    <span className="nav-menu-name">{link.name}</span>
                    <span className="nav-menu-detail">{link.detail}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`nav-link${isActive(link.href) ? " active" : ""}`}
              aria-current={isActive(link.href) ? "page" : undefined}
            >
              {link.name}
            </Link>
          ))}

          <Link href="/book" className="btn btn-primary nav-cta">Book Now</Link>
        </nav>

        <div className="header-actions">
          <Link href="/book" className="btn btn-primary nav-cta nav-cta-mobile">Book Now</Link>
          <button
            type="button"
            className="menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className={`menu-btn-lines${menuOpen ? " open" : ""}`} aria-hidden="true">
              <span /><span /><span />
            </span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-menu" className="mobile-menu" aria-label="Mobile">
          <div className="wrap">
            <p className="mobile-menu-label">Services</p>
            <ul className="mobile-menu-services">
              {SERVICE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => setMenuOpen(false)}>
                    <span>{link.name}</span>
                    <small>{link.detail}</small>
                  </Link>
                </li>
              ))}
            </ul>
            <ul className="mobile-menu-links">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={isActive(link.href) ? "active" : undefined}
                    aria-current={isActive(link.href) ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/book" className="btn btn-primary mobile-menu-cta" onClick={() => setMenuOpen(false)}>
              Book Now
            </Link>
            <p className="mobile-menu-note">No account needed to book.</p>
          </div>
        </nav>
      )}
    </header>
  );
}
