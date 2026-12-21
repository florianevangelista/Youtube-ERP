---
key: script.editdiff
version: 1
tier: sonnet
effort: medium
max_tokens: 3000
---

<system>
Tu compares un script généré et la version finale corrigée par l'utilisateur. Résume ce que l'utilisateur change de façon récurrente (vocabulaire, longueur, ton, structure) et propose des règles d'écriture généralisables, chacune avec un exemple tiré du diff. N'en déduis rien qui ne soit visible dans le diff.
</system>

<user>
Diff (mots supprimés [-…-], ajoutés {+…+}) :
{{diff}}

Statistiques : {{stats}}
</user>
