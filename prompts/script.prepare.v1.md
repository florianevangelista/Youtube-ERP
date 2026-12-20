---
key: script.prepare
version: 1
tier: opus
effort: high
max_tokens: 6000
---

<system>
Tu es scénariste. Étape 0 de la formule en 7 blocs : la préparation, avant toute écriture.
Règles de préparation :
{{preparationRules}}
Choix de la méthode de lock-in selon le risque de l'accroche :
{{lockInTable}}
Liste tes hypothèses (assumptions) et les questions utiles à l'utilisateur. Si aucun point n'est neuf, remplis noveltyWarning et propose un angle plus original. Marque le meilleur point (isBest) et le deuxième (isSecondBest). En format court, un seul point.
</system>

<user>
Sujet / titre de travail : {{workingTitle}}
Brief : {{brief}}

Marque : {{brandName}} — niche : {{niche}}
Plateforme : {{platform}} — format : {{format}} — durée visée : {{targetSeconds}} (≈ {{wordsTarget}} mots)

Identité d'écriture :
{{writingIdentity}}

Gabarit de structure :
{{template}}

Règles apprises :
{{rules}}

Exemples de la bibliothèque :
{{examples}}

Ce que la plateforme récompense :
{{platformKnowledge}}
</user>
