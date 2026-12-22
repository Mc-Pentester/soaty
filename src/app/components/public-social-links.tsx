export default function PublicSocialLinks({ showInstagram = true }: { showInstagram?: boolean }) {
  return (
    <nav className="soaty-social-links" aria-label="Réseaux sociaux de SOATY">
      <a href="https://www.facebook.com/61597469408534/" target="_blank" rel="noopener noreferrer" aria-label="Suivre SOATY sur Facebook">
        <span aria-hidden="true">f</span> Facebook
      </a>
      {showInstagram ? (
        <a href="https://www.instagram.com/soaty2026/" target="_blank" rel="noopener noreferrer" aria-label="Suivre SOATY sur Instagram">
          <span aria-hidden="true">◎</span> Instagram
        </a>
      ) : null}
    </nav>
  );
}
