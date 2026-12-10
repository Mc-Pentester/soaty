# Phase 8.4.5 — Pièces justificatives financières sécurisées

## Périmètre livré

- Les justificatifs de dépenses sont conservés dans un stockage objet compatible S3, avec un bucket privé.
- Les clés d’objets sont générées côté serveur et ne contiennent aucun nom de fichier fourni par l’utilisateur.
- Formats autorisés : PDF, JPEG et PNG, contrôlés par signature binaire (pas seulement par l’extension ou le MIME déclaré).
- Taille maximale : 10 Mio par fichier; le corps multipart est limité avant son analyse.
- Les fichiers ne sont jamais servis depuis une URL publique ni depuis le stockage objet directement.
- Le téléchargement passe par une route authentifiée qui recontrôle la permission `expenses:read`, vérifie la taille et le SHA-256, puis renvoie le fichier en pièce jointe avec `nosniff`, `no-store` et une politique CSP restrictive.
- L’ajout exige `expenses:create`; chaque ajout crée une entrée d’audit sans contenu du fichier ni donnée de bénéficiaire.
- Les anciennes valeurs `Expense.documentUrl` restent dans la base pour préserver l’historique, mais le nouveau formulaire ne crée plus de liens externes et ne les ouvre plus.
- Aucune suppression de justificatif n’est proposée : conservation et audit restent intacts.

## Configuration de production

Le code utilise l’API S3 avec signature AWS Signature Version 4 et peut fonctionner avec un fournisseur S3-compatible (par exemple Cloudflare R2 ou un service S3 standard).

Créer un bucket privé, désactiver tout accès public, puis créer des identifiants limités à ce bucket avec les opérations objet nécessaires (lecture, écriture et suppression de compensation). Aucun CORS navigateur n’est nécessaire : les échanges sont exclusivement serveur à serveur.

Ajouter dans l’environnement Render du service web :

- `DOCUMENT_STORAGE_ENDPOINT` : endpoint HTTPS du compte/fournisseur, sans chemin de bucket.
- `DOCUMENT_STORAGE_BUCKET` : nom du bucket privé.
- `DOCUMENT_STORAGE_REGION` : région S3 du fournisseur (valeur `auto` pour les fournisseurs qui la demandent).
- `DOCUMENT_STORAGE_ACCESS_KEY_ID` et `DOCUMENT_STORAGE_SECRET_ACCESS_KEY` : identifiants restreints au bucket.

Ne jamais préfixer ces secrets par `NEXT_PUBLIC_`, ne pas les committer et ne pas réutiliser une clé administrateur globale.

## Déploiement et vérifications requises

1. Appliquer la migration Prisma `20261210223000_secure_expense_documents` pendant le déploiement.
2. Configurer les cinq variables de stockage dans Render avant d’activer l’ajout de justificatifs.
3. Vérifier qu’un utilisateur sans session obtient 401 et qu’un rôle sans `expenses:read` obtient 403 au téléchargement.
4. Vérifier les rejets des fichiers trop volumineux, MIME/signature incohérents et formats non autorisés.
5. Faire un essai réel avec un PDF et une image, vérifier le téléchargement authentifié et le SHA-256.
6. Vérifier qu’aucune URL publique ou clé d’objet n’est exposée dans les réponses API.

Si le stockage n’est pas configuré, l’API renvoie 503 sans accepter de lien public comme solution de repli. Les données historiques et les dépenses restent accessibles.

## Limites explicites

La validation du type et de la signature réduit les fichiers inattendus, mais ne remplace pas un antivirus ou une analyse anti-malware. Les pièces sont téléchargées en pièce jointe plutôt qu’intégrées dans une page. La validation réelle du fournisseur et des variables Render reste une étape de déploiement; la CI ne prouve pas l’accès au bucket de production.
