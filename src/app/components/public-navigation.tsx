"use client";

import { useState } from "react";

type PublicNavigationProps = {
  lang: "fr" | "ht" | "en";
  isHome: boolean;
  isAbout?: boolean;
  labels: {
    home: string;
    about: string;
    actions: string;
    campaigns: string;
    faq: string;
    contact: string;
    menu: string;
    close: string;
    language: string;
  };
};

export default function PublicNavigation({ lang, isHome, isAbout = false, labels }: PublicNavigationProps) {
  const [open, setOpen] = useState(false);
  const homeAnchor = (anchor: string) => isHome ? anchor : `/?lang=${lang}${anchor}`;
  const links = [
    { href: homeAnchor("#top"), label: labels.home, active: isHome },
    { href: `/a-propos?lang=${lang}`, label: labels.about, active: isAbout },
    { href: homeAnchor("#mission"), label: labels.actions },
    { href: `/campagnes?lang=${lang}`, label: labels.campaigns },
    { href: homeAnchor("#faq"), label: labels.faq },
    { href: homeAnchor("#contact"), label: labels.contact },
  ];

  return (
    <>
      <button
        className="soaty-mobile-menu-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="soaty-public-navigation"
        aria-label={open ? labels.close : labels.menu}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true">{open ? "×" : "☰"}</span>
        <span>{open ? labels.close : labels.menu}</span>
      </button>
      <nav
        id="soaty-public-navigation"
        className={`soaty-nav${open ? " is-open" : ""}`}
        aria-label={labels.menu}
      >
        {links.map((link, index) => (
          <a
            key={`${link.href}-${index}`}
            className={link.active ? "active" : undefined}
            href={link.href}
            style={{ textDecoration: "none" }}
            onClick={() => setOpen(false)}
          >
            {link.label}
          </a>
        ))}
        <div className="soaty-mobile-languages" aria-label={labels.language}>
          <span>{labels.language}</span>
          {(["fr", "ht", "en"] as const).map((language) => (
            <a
              key={language}
              href={`/?lang=${language}`}
              style={{ textDecoration: "none" }}
              aria-current={lang === language ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {language.toUpperCase()}
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}
