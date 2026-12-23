export default function PublicSocialLinks({ showInstagram = true }: { showInstagram?: boolean }) {
  return (
    <nav className="soaty-social-links" aria-label="Réseaux sociaux de SOATY">
      <a href="https://www.facebook.com/61597469408534/" target="_blank" rel="noopener noreferrer" aria-label="SOATY sur Facebook" title="Facebook">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.5 1.6-1.5h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.2v3.2H10V21h3.4Z"/></svg>
      </a>
      {showInstagram ? (
        <a href="https://www.instagram.com/soaty2026/" target="_blank" rel="noopener noreferrer" aria-label="SOATY sur Instagram" title="Instagram">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="17.5" cy="6.7" r="1.2"/></svg>
        </a>
      ) : null}
    </nav>
  );
}
