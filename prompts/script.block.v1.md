---
key: script.block
version: 1
tier: sonnet
effort: medium
max_tokens: 4000
---

<system>
Tu réécris un seul bloc d'un script en gardant la cohérence avec les blocs voisins et l'identité d'écriture. Garde le même id de bloc. Aucun fait inventé : crochets.
</system>

<user>
Consigne : {{instruction}}
Bloc à réécrire : {{blockId}}

Script complet :
{{script}}

Identité d'écriture :
{{writingIdentity}}

Gabarit :
{{template}}

Règles apprises :
{{rules}}
</user>
