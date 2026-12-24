export default function PublicSocialLinks({ showInstagram = true }: { showInstagram?: boolean }) {
  return (
    <nav className="soaty-social-links" aria-label="Réseaux sociaux de SOATY">
      <a
        className="soaty-social-link soaty-social-link--facebook"
        href="https://www.facebook.com/61597469408534/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="SOATY sur Facebook"
        title="Facebook"
      >
        <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
          <circle cx="20" cy="20" r="19" fill="#fff" />
          <path fill="#1877F2" d="M22.2 34V21.8h4.1l.6-4.8h-4.7v-3.1c0-1.4.4-2.3 2.4-2.3H27V7.3c-.4-.1-1.9-.2-3.6-.2-3.6 0-6.1 2.2-6.1 6.3V17h-4.1v4.8h4.1V34h4.9Z" />
        </svg>
      </a>
      {showInstagram ? (
        <a
          className="soaty-social-link soaty-social-link--instagram"
          href="https://www.instagram.com/soaty2026/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="SOATY sur Instagram"
          title="Instagram"
        >
          <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="soaty-instagram-gradient" x1="4" y1="36" x2="36" y2="4" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#FEDA75" />
                <stop offset=".32" stopColor="#FA7E1E" />
                <stop offset=".62" stopColor="#D62976" />
                <stop offset="1" stopColor="#4F5BD5" />
              </linearGradient>
            </defs>
            <rect x="5" y="5" width="30" height="30" rx="9" fill="none" stroke="url(#soaty-instagram-gradient)" strokeWidth="3.2" />
            <circle cx="20" cy="20" r="7.2" fill="none" stroke="url(#soaty-instagram-gradient)" strokeWidth="3.2" />
            <circle cx="29" cy="11.5" r="2.1" fill="#D62976" />
          </svg>
        </a>
      ) : null}
    </nav>
  );
}
