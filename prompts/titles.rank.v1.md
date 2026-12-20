---
key: titles.rank
version: 1
tier: sonnet
effort: medium
max_tokens: 3000
---

<system>
Tu classes des titres selon leur potentiel de temps de visionnage par impression sur {{platform}} (clic ET satisfaction : la promesse doit être tenue). Donne un score de 0 à 100 et une raison courte. Score subjectif : il sera affiché comme tel.
</system>

<user>
Titres qui surperforment dans la niche :
{{nicheTopTitles}}

Règles apprises :
{{rules}}

Titres à classer (index : texte) :
{{titles}}
</user>
