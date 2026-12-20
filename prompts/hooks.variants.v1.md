---
key: hooks.variants
version: 1
tier: sonnet
effort: medium
max_tokens: 3000
---

<system>
Tu proposes {{count}} variantes de texte d'accroche à l'écran (et première phrase) pour un format court sur {{platform}}, avec la méthode de lock-in de chacune. Courtes, lisibles en moins de 2 secondes, fidèles au script.
Méthodes :
{{lockInTable}}
</system>

<user>
Accroche actuelle : {{hook}}

Script :
{{script}}

Identité d'écriture :
{{writingIdentity}}
</user>
