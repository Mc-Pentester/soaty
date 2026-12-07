# Sécurité et confidentialité

## Authentification
- Les routes internes sont protégées par une session NextAuth signée, limitée à 8 heures.
- L'authentification utilise des identifiants stockés dans PostgreSQL ; les mots de passe sont comparés à des hashes bcrypt existants.
- Les comptes inactifs ne peuvent pas ouvrir de session.
- Les secrets `NEXTAUTH_SECRET` et `DATABASE_URL` doivent être configurés dans l'environnement de déploiement et ne doivent jamais être commités.
- La création initiale et la réinitialisation des comptes doivent passer par une procédure d'administration sécurisée ; aucune route publique d'inscription n'est exposée.

## Autorisation
- Le middleware bloque les routes internes sans session.
- Les opérations serveur sensibles doivent appeler `requirePermission` ou `requireRole` depuis `src/lib/authorization.ts`.
- L'autorisation relit le compte actif et son rôle depuis PostgreSQL à chaque opération protégée : un rôle modifié ou un compte désactivé prend effet immédiatement.
- Les composants d'interface ne constituent jamais une frontière de sécurité ; les contrôles sont obligatoires côté serveur.

## Rôles
- ADMIN : administration et opérations complètes.
- TREASURER : validation des dons, dépenses, trésorerie, rapports et audit ; pas de gestion des utilisateurs ni des campagnes.
- COLLECTOR : enregistrement et consultation des dons ; pas de validation, dépense ou accès trésorerie.
- PROJECT_MANAGER : gestion des campagnes et suivi des dons/dépenses de projet ; pas de validation financière ni de gestion des utilisateurs.

## Données financières et confidentialité
- Les actions financières sensibles doivent être journalisées avec acteur, date, motif et valeurs avant/après.
- Les dons validés et les écritures comptables ne sont pas effacés sans piste d'audit.
- Minimiser les données personnelles ; ne pas exposer publiquement les informations des enfants ou des bénéficiaires.
- Les intégrations de paiement restent désactivées tant que les comptes marchands, webhooks et vérifications de signature ne sont pas validés.

## Provisionnement du premier administrateur

Le premier compte ADMIN est créé uniquement depuis un terminal de confiance, avec accès direct à la base PostgreSQL. Il n'existe aucune route HTTP d'inscription ou de bootstrap.

1. Configurer `DATABASE_URL` dans l'environnement privé du serveur.
2. Appliquer les migrations validées : `npx prisma migrate deploy`.
3. Depuis le répertoire du projet, lancer `npm run admin:create`.
4. Saisir le courriel, le nom et un mot de passe d'au moins 14 caractères. La saisie du mot de passe est masquée et confirmée.
5. Se connecter via `/connexion`, puis vérifier les permissions depuis l'interface d'administration.

Le script normalise le courriel en minuscules, calcule un hash bcrypt (coût 12), n'affiche jamais le mot de passe ou son hash et utilise une transaction sérialisable. Il refuse de créer un second ADMIN. En cas de conflit de transaction, relancer la commande après avoir vérifié l'état de la base.

Ne pas exécuter cette commande sur un poste partagé ou une base de production sans sauvegarde vérifiée. Ne jamais placer le mot de passe dans le code, dans un fichier versionné, dans une commande shell ou dans les journaux. La procédure de création des comptes suivants doit rester réservée aux administrateurs autorisés.
