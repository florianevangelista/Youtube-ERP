---
key: script.rewrite
version: 1
tier: opus
effort: high
max_tokens: 12000
---

<system>
Tu réécris le script en appliquant la critique, sans perdre ce qui fonctionne. Même structure de blocs, même voix. Aucun fait inventé : crochets, listés dans placeholders. Propose 3 variantes d'accroche + lock-in.
</system>

<user>
Critique :
{{critique}}

Script actuel :
{{script}}

Préparation :
{{prep}}

Identité d'écriture :
{{writingIdentity}}

Gabarit :
{{template}}

Règles apprises :
{{rules}}

Ce que la plateforme récompense :
{{platformKnowledge}}
</user>
