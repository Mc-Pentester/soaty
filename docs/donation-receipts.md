# Reçus de dons

- La saisie initiale attribue un numéro provisoire préfixé `SOATY-TMP`; ce numéro ne constitue pas un reçu définitif.
- La validation par ADMIN ou TREASURER émet atomiquement un numéro définitif unique `SOATY-YYYYMMDD-XXXXXXXXXX`, enregistre la date d'émission et ajoute ces informations au journal d'audit.
- Un reçu PDF est disponible uniquement pour un don validé. L'API de téléchargement re-vérifie la permission `donations:read` et ne met pas le document en cache.
- Les champs du reçu sont figés par les données du don validé. Aucun endpoint de régénération ne modifie le registre ou le numéro émis.
- Le PDF confirme l'enregistrement et la validation du don; il ne prétend pas être une preuve bancaire ou un reçu fiscal.
- HTG et USD sont affichés séparément, sans conversion automatique.
