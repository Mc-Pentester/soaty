# Phase 8.5.2 — Transferts entre comptes de trésorerie

## Fonctionnalités
- Transfert interne entre deux comptes actifs de SOATY.
- Source et destination obligatoirement distinctes et de même devise (HTG ou USD).
- Montant positif en unités monétaires, stocké en centimes.
- Solde source recalculé à partir du solde d'ouverture, des ajustements et de tous les transferts entrants/sortants.
- Refus d'un transfert supérieur au solde disponible.
- Écriture de transfert unique et atomique : débit source et crédit destination sont représentés par le même mouvement, sans double saisie.
- Motif obligatoire, référence facultative, date d'opération et utilisateur auteur.
- Journal d'audit dans la même transaction; aucune suppression ou modification d'un transfert.
- Lecture via `treasury:read`; création via `treasury:manage`.

## Limites comptables
Un transfert ne constitue ni un don ni une dépense et ne modifie pas les rapports de revenus/dépenses. Il ne convertit pas les devises. Les allocations des dons validés et l'enregistrement du paiement effectif des dépenses approuvées seront traités séparément. Le rapprochement avec les relevés bancaires reste une étape ultérieure.
