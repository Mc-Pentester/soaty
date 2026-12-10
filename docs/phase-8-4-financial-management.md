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

### Étapes suivantes de la phase
- Rapports financiers enrichis, exports et états de transparence.
- Gestion sécurisée des pièces justificatives (stockage privé, contrôle d’accès et téléchargement authentifié).

## Règles comptables et de sécurité
- Les dons ne deviennent des recettes qu’après validation; les paiements en attente/échoués ne sont jamais comptabilisés.
- Les montants HTG et USD sont présentés séparément.
- Toute dépense doit porter un motif et une trace d’audit.
- Les corrections futures devront être tracées; pas de suppression destructive.
- Les URL de justificatifs sont des références externes HTTPS seulement dans cette première livraison. Ne pas y placer de documents publics ou sensibles; le stockage privé sera ajouté dans une étape distincte.
- Les opérations financières restent privées et sans cache.
- La migration des bénéficiaires de la phase 8.3 et les dossiers d’enfants ne sont pas modifiés.

## Déploiement
La sous-phase 8.4.1 réutilise le modèle `Expense` existant. La sous-phase 8.4.2 ajoute le modèle `Budget`, la relation facultative des dépenses vers un budget et une migration Prisma dédiée. La migration doit être appliquée par `prisma migrate deploy` avant d’activer la nouvelle interface. Les nouvelles routes et pages doivent être validées par la CI avant intégration.
