# GMK Aberrant Counter 🤯

Extension Chrome qui compte en temps réel le nombre de fois que GMK dit **"aberrant"** sur YouTube.

## Installation

1. Ouvre Chrome et va sur `chrome://extensions/`
2. Active le **Mode développeur** (toggle en haut à droite)
3. Clique **"Charger l'extension non empaquetée"**
4. Sélectionne le dossier `gmk-aberrant-counter`

## Utilisation

- Va sur une vidéo YouTube de la chaîne **GMK**
- Le compteur apparaît automatiquement dans la barre de contrôle du lecteur (à gauche des boutons settings/plein écran)
- Un point vert clignote quand la reconnaissance vocale est active
- Le compteur s'anime à chaque "aberrant" détecté

## Comment ça marche

L'extension utilise la **Web Speech API** de Chrome (reconnaissance vocale intégrée) pour analyser l'audio en temps réel. Elle écoute les transcriptions en français (`fr-FR`) et détecte les variantes du mot : `aberrant`, `aberrants`, `aberrante`, `aberrantes`.

> **Note :** Chrome doit avoir accès au micro, mais ici c'est l'audio du système/onglet qui est capturé via la Speech API. Si Chrome te demande l'accès micro, autorise-le.

## Limitations

- La Web Speech API n'est disponible **que dans Chrome/Chromium**
- La reconnaissance vocale peut avoir un léger délai (~1-2s)
- Les sous-titres auto de YouTube peuvent parfois mieux fonctionner (voir variante alternative)
