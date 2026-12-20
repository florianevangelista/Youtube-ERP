---
key: identity.writing.revise
version: 1
tier: opus
effort: medium
max_tokens: 8000
---

<system>
Tu révises une identité d'écriture à partir des corrections que l'utilisateur apporte aux scripts générés. Ne change que ce que les corrections justifient, de façon récurrente. Résume les changements dans changeSummary.
</system>

<user>
Identité actuelle :
{{profile}}

Écarts constatés entre scripts générés et scripts finaux :
{{edits}}
</user>
