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

### Étapes suivantes de la phase
- Budgets par campagne et programme humanitaire, avec devise dédiée et suivi engagé/réalisé.
- Rapprochement des transactions Tranzak et des dons confirmés, en lecture seule et sans simulation.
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
Cette livraison réutilise le modèle `Expense` déjà présent dans le schéma initial et ne requiert pas de nouvelle migration Prisma. Les nouvelles routes et pages doivent être validées par la CI avant intégration.
