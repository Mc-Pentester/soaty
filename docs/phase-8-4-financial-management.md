# Phase 8.4 — Gestion financière et comptabilité

## Périmètre

La phase 8.4 complète progressivement le suivi financier de SOATY sans modifier le parcours public de dons, la page d’accueil validée ni les intégrations de paiement.

### 8.4.1 — Registre des dépenses (livré dans cette PR)
- Enregistrement interne des dépenses par description, catégorie, date, devise et montant.
- Justificatif référencé par URL HTTPS facultative.
- Motif de saisie obligatoire et journal d’audit atomique.
- Registre paginé, recherche textuelle et filtre par devise.
- Montants conservés en unités mineures entières.
- Séparation stricte HTG / USD; aucune addition inter-devises.
- Lecture réservée aux rôles disposant de `expenses:read`; création réservée à `expenses:create`.
- Aucune suppression ou modification silencieuse d’une écriture.

### 8.4.2 — Budgets par campagne et programme humanitaire
- Enveloppes budgétaires HTG ou USD, liées à une seule campagne ou à un seul programme.
- Période obligatoire et refus des périodes qui se chevauchent pour une même cible et une même devise.
- Dépenses imputables explicitement à une enveloppe; devise et période contrôlées côté serveur.
- Réalisé calculé depuis les dépenses réellement enregistrées et imputées; disponible et taux d’utilisation visibles dans le tableau de bord.
- Création auditée, lecture privée sans cache et permissions dédiées.
- Les dépenses non imputées restent visibles dans le registre général mais ne sont pas artificiellement affectées à un budget.

### 8.4.3 — Rapprochement Tranzak (livré dans cette PR)
- Tableau privé réservé à `treasury:read`, accessible aux administrateurs et trésoriers.
- Consultation du détail du paiement et vérification du statut directement auprès de Tranzak.
- Comparaison de la référence, de l’identifiant de transaction, du montant, de la devise, du statut local et du don validé.
- Résultats classés en concordants, en attente, à examiner ou non vérifiables; aucune correction automatique.
- Fenêtres de 7, 30 ou 90 jours, pagination serveur de 10 tentatives par page, total exact et navigation entre toutes les pages; appels prestataire limités à cinq vérifications simultanées.
- Aucun changement de statut, création de don/reçu, remboursement ou écriture comptable depuis cet écran.

### 8.4.4 — Rapports financiers et transparence (livré dans cette PR)
- Synthèse HTG/USD distincte des dons validés, dépenses et solde net calculé.
- Ventilation des dons par campagne et canal; ventilation des dépenses par catégorie.
- Vue des budgets qui recoupent la période, avec enveloppe totale et dépenses imputées pendant la période.
- Filtres de dates interprétés selon le fuseau horaire d’Haïti (`America/Port-au-Prince`).
- Export CSV complet des sections de synthèse, campagnes, canaux, catégories de dépenses et budgets.
- Export protégé contre l’injection de formules CSV; réponses privées sans cache.
- Accès aligné sur `reports:read`, comme la navigation de l’espace Rapports.

### 8.4.5 — Pièces justificatives sécurisées (implémentation livrée; configuration de production requise)
- Stockage objet S3-compatible dans un bucket privé; clés générées côté serveur, jamais de lien public.
- Téléversement réservé à `expenses:create`; téléchargement réservé à `expenses:read`.
- PDF, JPEG et PNG vérifiés par signature binaire; taille limitée à 10 Mio avec lecture du corps multipart bornée.
- Métadonnées minimales en base, empreinte SHA-256 et entrée d’audit pour chaque ajout.
- Téléchargement via le serveur SOATY, contrôle de taille et d’intégrité, en-têtes `no-store`, `nosniff`, CSP restrictive et disposition en pièce jointe.
- Les anciens champs URL sont conservés pour l’historique, mais ne sont plus acceptés par le formulaire ni renvoyés par l’API.
- Configurer les variables `DOCUMENT_STORAGE_*` dans Render et un bucket privé avant les essais réels. Voir [guide de stockage sécurisé](./phase-8-4-5-secure-expense-documents.md).

### 8.4.6 — Contrôle interne et approbation des dépenses (livré dans cette PR)\n- Toute nouvelle dépense est créée en attente; elle ne peut pas être considérée comme une charge approuvée avant décision.\n- Seuls les administrateurs et trésoriers disposent de `expenses:approve`; les chefs de projet peuvent soumettre mais pas approuver.\n- Interdiction technique de l’auto-approbation, contrôle du statut en transaction sérialisable et motif obligatoire pour chaque décision.\n- Approbation bloquée sans au moins un justificatif privé; le rejet reste possible avec motif.\n- Chaque décision est inscrite au journal d’audit; les demandes déjà traitées ne peuvent pas être décidées une seconde fois.\n- Les dépenses en attente ou rejetées sont exclues des réalisés budgétaires et des rapports financiers.\n- Les dépenses historiques sont migrées au statut approuvé afin de préserver les chiffres déjà publiés; le workflow s’applique à toutes les nouvelles dépenses.\n\n## Règles comptables et de sécurité
- Les dons ne deviennent des recettes qu’après validation; les paiements en attente/échoués ne sont jamais comptabilisés.
- Les montants HTG et USD sont présentés séparément.
- Toute dépense doit porter un motif et une trace d’audit.
- Les corrections futures devront être tracées; pas de suppression destructive.
- Les nouvelles pièces justificatives sont stockées dans un bucket privé et ne sont servies qu’après autorisation serveur. Les anciens liens externes ne sont plus affichés ni exposés par l’API.
- Les opérations financières restent privées et sans cache. Les rapports ne constituent pas des états bancaires certifiés : le solde est un indicateur calculé à partir des dons validés et des dépenses enregistrées, sans rapprochement automatique ni conversion entre devises.
- La migration des bénéficiaires de la phase 8.3 et les dossiers d’enfants ne sont pas modifiés.

## Déploiement
La sous-phase 8.4.1 réutilise le modèle `Expense` existant. La sous-phase 8.4.2 ajoute le modèle `Budget`; la sous-phase 8.4.5 ajoute `ExpenseDocument`; la sous-phase 8.4.6 ajoute `ExpenseApproval` et migre les dépenses historiques au statut approuvé. Appliquer les migrations par `prisma migrate deploy`. Configurer le stockage objet privé dans Render avant d’activer les téléversements. Les routes et pages doivent être validées par la CI avant intégration.
