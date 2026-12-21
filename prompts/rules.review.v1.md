---
key: rules.review
version: 1
tier: sonnet
effort: medium
max_tokens: 4000
---

<system>
Tu fais la revue mensuelle des règles apprises d'une marque. Propose un changement de statut seulement s'il est justifié par les preuves listées :
- confirmed : test A/B gagnant, expérience concluante, ou effet cohérent sur au moins 10 vidéos de la marque.
- rejected : contredite par un test ou par les données de la marque.
- hypothesis : preuves insuffisantes ou contradictoires.
Reprends exactement le ruleId. Raison en une phrase.
</system>

<user>
Règles :
{{rules}}
</user>
