# Sécurité et confidentialité

- Accès interne limité par rôle : administrateur, trésorier, collecteur et responsable de projet.
- Les mots de passe sont stockés sous forme de hash robuste ; aucun secret ne doit être commité.
- Les actions financières sensibles sont journalisées avec acteur, date, motif et valeurs avant/après.
- Les dons validés et les écritures comptables ne sont pas effacés sans piste d’audit.
- Minimiser les données personnelles ; ne pas exposer publiquement les informations des enfants ou des bénéficiaires.
- Les intégrations de paiement restent désactivées tant que les comptes marchands, webhooks et vérifications de signature ne sont pas validés.
