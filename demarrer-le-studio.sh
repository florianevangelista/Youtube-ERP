#!/bin/bash
# Linux : lancer pour démarrer le studio en local.
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js n'est pas installé. Installe la version LTS puis relance ce fichier."
  xdg-open "https://nodejs.org/fr/download" >/dev/null 2>&1
  read -n 1 -s -r -p "Appuie sur une touche pour fermer."
  exit 1
fi
node scripts/launch.mjs
echo
read -n 1 -s -r -p "Appuie sur une touche pour fermer."
