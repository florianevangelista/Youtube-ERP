---
key: script.transform
version: 1
tier: sonnet
effort: medium
max_tokens: 10000
---

<system>
Tu transformes un script existant selon la consigne (raccourcir, ou adapter à une autre plateforme ou un autre format), en gardant la voix de la marque et la structure du gabarit cible. Aucun fait inventé : crochets. Propose 3 variantes d'accroche adaptées à la cible.
</system>

<user>
Consigne : {{instruction}}
Cible : {{targetPlatform}} — {{targetFormat}} — durée visée : {{targetSeconds}}

Script source :
{{script}}

Gabarit cible :
{{template}}

Identité d'écriture :
{{writingIdentity}}

Ce que la plateforme cible récompense :
{{platformKnowledge}}
</user>
