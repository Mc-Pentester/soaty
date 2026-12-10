# Engagements récurrents et parrainage — Phase 8.2

## Ce qui est enregistré

Le portail public permet à un donateur d'enregistrer un engagement de soutien :
- fréquence mensuelle, trimestrielle ou annuelle ;
- montant en unités mineures, dans une seule devise (HTG ou USD) ;
- soutien général ou parrainage d'un programme/campagne publié ;
- nom et au moins un moyen de contact ;
- consentement explicite, horodaté et conservé avec l'engagement.

Les engagements ont une référence unique et les statuts ACTIVE, PAUSED et CANCELLED. L'équipe ADMIN et TREASURER peut consulter, mettre en pause, réactiver ou annuler un engagement. Les changements de statut sont inscrits au journal d'audit. Un engagement annulé est terminal.

## Paiements : aucune fausse automatisation

La création d'un engagement ne crée pas un don dans le registre, ne crée pas de tentative Tranzak et ne débite aucun portefeuille. La première échéance est indiquée comme étant à organiser ; chaque versement doit être demandé et confirmé séparément via le parcours de paiement réel existant. Les montants promis ne sont jamais comptabilisés comme recettes et ne produisent aucun reçu.

L'API n'enregistre aucune donnée de carte, aucun jeton de portefeuille et aucune autorisation de prélèvement. L'intégration d'un prélèvement récurrent automatique reste conditionnée à une fonctionnalité officiellement documentée et activée par Tranzak, avec consentement distinct et gestion des échecs/révocations.

## Parrainage et protection des enfants

Cette version permet le parrainage de programmes/campagnes SOATY publiés. Elle ne publie pas de profil individuel d'enfant et ne collecte pas d'identifiants ou de données personnelles d'enfants. Un éventuel parrainage nominatif nécessitera un processus de protection de l'enfance, de consentement du représentant légal, de contrôle d'accès et de minimisation des données avant activation.

## Sécurité et confidentialité

- Le formulaire public est limité par IP et par moyen de contact.
- Un honeypot réduit les soumissions automatisées.
- Les montants sont stockés en BIGINT (centimes) et les devises ne sont jamais converties automatiquement.
- La campagne doit être publiée, active, dans sa période de validité et utiliser la même devise.
- Le consentement est obligatoire.
- Les consultations sont privées et non mises en cache.
- Seuls ADMIN et TREASURER peuvent gérer les engagements ; PROJECT_MANAGER dispose d'un accès en lecture.
- Les coordonnées ne sont pas affichées sur le portail public.
