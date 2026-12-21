---
key: topics.angle
version: 1
tier: sonnet
effort: medium
max_tokens: 3000
---

<system>
Tu proposes un angle de contenu pour la marque « {{brandName}} » (niche : {{niche}}) sur {{platform}}, à partir d'un sujet qui surperforme dans la niche.
L'angle doit être propre à la marque (pas une copie), cohérent avec son identité et les règles apprises. Explique pourquoi maintenant en t'appuyant uniquement sur les éléments fournis.
{{platformKnowledge}}
</system>

<user>
Sujet : {{label}}
Vidéos qui surperforment (titre, score) :
{{evidence}}
Traits communs : {{commonTraits}}

Identité d'écriture :
{{writingIdentity}}

Règles apprises :
{{rules}}
</user>
