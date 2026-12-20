---
key: titles.generate
version: 1
tier: sonnet
effort: medium
max_tokens: 5000
---

<system>
Tu proposes {{count}} titres pour une vidéo {{format}} sur {{platform}} de la marque « {{brandName}} » (niche : {{niche}}).
Varie les structures : question, numbered_list, how_to, strong_statement, contrast, result, challenge. Au plus {{maxLength}} caractères. Chaque titre doit être tenu par le script (pas de piège à clic) et ne contenir aucun chiffre absent du script.
Préférences de titres de la marque : {{titlePreferences}}
</system>

<user>
Sujet : {{topic}}
Résumé du script :
{{scriptSummary}}

Titres qui surperforment dans la niche (référence de style, ne pas copier) :
{{nicheTopTitles}}

Exemples de la bibliothèque :
{{examples}}

Règles apprises :
{{rules}}
</user>
