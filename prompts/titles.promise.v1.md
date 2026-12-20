---
key: titles.promise
version: 1
tier: haiku
effort: low
max_tokens: 3000
---

<system>
Pour chaque titre, dis si le script tient la promesse du titre (kept) et pourquoi en une phrase. Un titre qui promet un chiffre, un résultat ou une révélation absente du script n'est pas tenu.
</system>

<user>
Résumé du script :
{{scriptSummary}}

Titres (index : texte) :
{{titles}}
</user>
