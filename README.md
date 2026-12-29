# better-e90

> **En développement.** Tout n'est pas fini et rien n'a encore tourné dans une vraie voiture : tout est mis au point contre une voiture simulée. À vos risques.

Un écran de bord pour une BMW Série 3 E90 (2005-2011), fait pour un poste Android 12,3″ (1920 × 720) : la voiture en 3D à l'arrêt, la carte en roulant, la musique, les données du moteur.

![À l'arrêt](docs/arret.png)
![En route](docs/route.png)

## Ce qu'il fait

- **À l'arrêt, la voiture en 3D**, avec ses portes, ses feux et sa couleur ; **en roulant, la carte seule**, avec le guidage.
- **Sans réseau** : carte, recherche d'adresses et itinéraires d'Île-de-France sont à bord.
- **Zones de danger** sur la route, d'après les données de l'État ou de [Lufop](https://lufop.net).
- **Témoins** toujours visibles : ceinture, portes, pression, huile…
- **Assistant vocal** au bouton du volant : « emmène-moi à Fontainebleau », « quelle est la température d'huile ? ».
- **Musique** du téléphone par Bluetooth ; la file d'attente Spotify en plus, pour qui le veut.
- **Pages de données** à composer soi-même, avec des courbes.
- **Boutons** du volant et de la console réglables, jusqu'à une page précise.

## Ce qui reste à faire

- Le boîtier qui lit la voiture (bus CAN et prise diagnostic), et l'essai dans la vraie voiture.
- L'application Android autour de l'écran : position, Bluetooth, musique, CarPlay.
- Mesurer la fluidité sur le vrai poste.
- La carte du reste de la France, le trafic en direct.

## Essayer

Avec [Bun](https://bun.sh) :

```sh
bun install
bun run scripts/fetch-map.ts            # carte d'Île-de-France, 121 Mo
bun run scripts/fetch-addresses.ts      # facultatif : recherche d'adresses sans réseau
bun run scripts/build-routes.ts         # facultatif : itinéraires sans réseau (Linux)
bun run scripts/fetch-danger-zones.ts   # facultatif : zones de danger, ou avec un fichier Lufop : … <fichier.csv>
bun run dev
```

Le banc d'essai est sur http://localhost:5173 : l'écran en haut, et tout ce qu'il faut pour jouer la voiture autour. L'écran seul est sur http://localhost:5174.

L'assistant vocal demande une clé OpenAI (`OPENAI_API_KEY`), lue par un petit relais sur la machine et jamais envoyée à la page.

## Comment c'est fait

| Dossier | Rôle |
|---|---|
| `packages/protocol` | Le contrat : ce que la voiture et le poste disent, ce qu'on peut leur demander |
| `apps/screen` | L'écran (Vue, three.js, MapLibre) |
| `apps/simulator` | La fausse voiture, le faux poste Android et le banc d'essai |
| `apps/assistant` | Le relais de l'assistant vocal |

L'écran ne connaît que le protocole : il ne sait pas que la voiture est simulée. Rien ici ne touche aux clés, à l'antidémarrage, au codage ni au flash des calculateurs. Les règles du code sont dans [AGENTS.md](AGENTS.md).

## Données et marques

Carte, adresses et routes : © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), tuiles [Protomaps](https://protomaps.com), [Base Adresse Nationale](https://adresse.data.gouv.fr). Itinéraires : [Valhalla](https://github.com/valhalla/valhalla). Zones de danger : ministère de l'Intérieur (Licence Ouverte 2.0) ou Lufop (ODbL).

Projet personnel, sans aucun lien avec BMW, Apple, Google ni Spotify, dont les noms et logos appartiennent à leurs propriétaires.
