# Engagements récurrents et parrainage — Phase 8.2

## Ce qui est enregistré

Le portail public permet à un donateur d'enregistrer un engagement de soutien :
- fréquence mensuelle, trimestrielle ou annuelle ;
- montant en unités mineures, dans une seule devise (HTG ou USD) ;
- soutien général, parrainage d'un programme/campagne publié ou parrainage individuel d'un enfant déjà inscrit ;
- nom et au moins un moyen de contact ;
- consentement explicite, horodaté et conservé avec l'engagement.

Les engagements ont une référence unique et les statuts ACTIVE, PAUSED et CANCELLED. L'équipe ADMIN et TREASURER peut consulter, mettre en pause, réactiver ou annuler un engagement. Les changements de statut sont inscrits au journal d'audit. Un engagement annulé est terminal.

## Paiements : aucune fausse automatisation

La création d'un engagement ne crée pas un don dans le registre, ne crée pas de tentative Tranzak et ne débite aucun portefeuille. La première échéance est indiquée comme étant à organiser ; chaque versement doit être demandé et confirmé séparément via le parcours de paiement réel existant. Les montants promis ne sont jamais comptabilisés comme recettes et ne produisent aucun reçu.

L'API n'enregistre aucune donnée de carte, aucun jeton de portefeuille et aucune autorisation de prélèvement. L'intégration d'un prélèvement récurrent automatique reste conditionnée à une fonctionnalité officiellement documentée et activée par Tranzak, avec consentement distinct et gestion des échecs/révocations.

## Parrainage et protection des enfants

Le parrainage individuel est traité sans exposer les profils d'enfants au public. Le formulaire public enregistre une demande ou un engagement sans accepter d'identifiant enfant. L'équipe autorisée associe ensuite l'engagement ou l'intention à un dossier `Beneficiary` existant, après vérification. Plusieurs engagements et contributions peuvent être associés au même enfant. Les listes d'affectation ne renvoient que le nom, la référence interne et la tranche d'âge nécessaires au personnel autorisé; elles n'exposent ni responsables légaux, ni téléphone familial, ni photo, ni données de suivi. La contribution réellement reçue est liée au bénéficiaire; seules les donations `VALIDATED` entrent dans les totaux, séparés entre HTG et USD. Les affectations sont journalisées et les suppressions de bénéficiaires liés sont protégées par clé étrangère.

## Sécurité et confidentialité

- Le formulaire public est limité par IP et par moyen de contact.
- Un honeypot réduit les soumissions automatisées.
- Les montants sont stockés en BIGINT (centimes) et les devises ne sont jamais converties automatiquement.
- La campagne doit être publiée, active, dans sa période de validité et utiliser la même devise.
- Le consentement est obligatoire.
- Les consultations sont privées et non mises en cache.
- Seuls les rôles explicitement autorisés peuvent consulter et gérer les engagements. L'affectation individuelle et la consultation des données de parrainage sont réservées à ADMIN.
- Les coordonnées ne sont pas affichées sur le portail public.
