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

Avec [Bun](https://bun.sh) 1.3 ou plus, sous Linux ou macOS :

```sh
bun install
bun run scripts/fetch-map.ts            # carte d'Île-de-France, 121 Mo
bun run scripts/fetch-addresses.ts      # facultatif : adresses sans réseau, environ 400 Mo téléchargés, 16 Mo gardés
bun run scripts/build-routes.ts         # facultatif : itinéraires sans réseau, 4 Go de mémoire, 600 Mo sur le disque
bun run scripts/fetch-danger-zones.ts   # facultatif : zones de danger, ou avec un fichier Lufop : … <fichier.csv>
bun run scripts/fetch-dictation.ts      # facultatif : assistant vocal sans réseau, 41 Mo
bun run dev
```

Le banc d'essai est sur http://localhost:5173 : l'écran en haut, et tout ce qu'il faut pour jouer la voiture autour. L'écran est noir tant que le contact n'est pas mis : cliquez sur « Démarrer le moteur ». L'écran seul est sur http://localhost:5174.

Les itinéraires sans réseau demandent `curl`, `unzip` et `python3`, et n'existent pas pour les Mac Intel. Sans eux, l'écran calcule en ligne.

Tout n'écoute que sur la machine elle-même. `bun run dev --lan` ouvre le banc au réseau local, et avec lui l'assistant et sa clé : à réserver à un réseau de confiance.

L'assistant vocal demande une clé OpenAI (`OPENAI_API_KEY`), lue par un petit relais sur la machine et jamais envoyée à la page. Le relais s'arrête à 40 échanges par heure et 150 par jour.

Sans réseau ou sans clé, il passe tout seul à bord, avec moins de vocabulaire : destinations, musique, pages, valeurs de la voiture. Le choix se fait dans Réglages, Musique et voix. Le micro ne marche que sur `localhost` : le navigateur le cache aux pages ouvertes par une autre adresse sans HTTPS.

## Mettre à jour les zones de danger depuis la voiture

Un petit serveur, le miroir (`apps/mirror`), prépare les zones de danger ; l'écran les prend en une touche dans Réglages, Navigation. Sans miroir, l'écran garde ce qu'il a à bord et ne propose rien.

- Chaque jour, il reprend les radars publiés par l'État. Si la source ne répond pas, le dernier bon fichier reste en ligne.
- Lufop refuse les téléchargements automatiques : téléchargez son fichier vous-même, puis déposez-le sur la page d'accueil du miroir, protégée par un jeton.
- Le fichier le plus récent est servi, celui de Lufop comptant pour 31 jours plus récent qu'il ne l'est. L'écran suit la même règle, y compris avec le fichier livré avec lui.

Pour l'essayer, une fois la carte téléchargée :

```sh
MIRROR_TOKEN=un-jeton-pour-essayer bun run --cwd apps/mirror dev   # http://localhost:4400
VITE_MIRROR=http://localhost:4400 bun run dev                      # dans un autre terminal
```

Pour l'installer, avec Docker, depuis la racine du dépôt :

```sh
docker build -f apps/mirror/Dockerfile -t e90-mirror .
docker run -d --name e90-mirror -p 4400:4400 -v e90-mirror:/data -e MIRROR_TOKEN="$(openssl rand -hex 24)" e90-mirror
```

Au premier démarrage, il télécharge la carte (121 Mo) dans `/data`. Pour la renouveler, supprimez-y `ile-de-france.pmtiles` et redémarrez-le.

| Variable | Rôle |
|---|---|
| `MIRROR_TOKEN` | Le jeton pour publier, 20 signes au moins. Sans lui, personne ne publie |
| `HOST`, `PORT` | Où il écoute : `0.0.0.0` et 4400 dans l'image |
| `MIRROR_DATA` | Son dossier : `/data` dans l'image, à garder sur un volume |
| `VITE_MIRROR` | Son adresse, donnée à la construction de l'écran : `VITE_MIRROR=https://… bun run --cwd apps/screen build` |

Mettez-le derrière un proxy en HTTPS : le jeton y passe. `/health` dit s'il est en marche et quand il a lu l'État pour la dernière fois.

## Mesurer

```sh
bun run bench avant                                # tout le trajet, dans un Chromium au processeur ralenti 4 fois
bun run bench apres --against avant                # la même chose après un changement, comparée
bun run bench apres --phases guidée,passage        # quelques phases seulement
bun run bench --compare avant,apres                # le tableau, sans rien mesurer
```

Autres options (`--passes`, `--code <commit>`) en tête de [bench.ts](apps/screen/bench/bench.ts). Sans carte graphique, ce banc compte le travail demandé ; il ne dit pas la vraie fluidité.

Pour elle, ouvrez l'écran construit avec `?essai` sur le poste, voiture arrêtée : il joue seul un trajet enregistré pendant deux minutes, sans simulateur ni boîtier, puis affiche les images par seconde de chaque étape, le démarrage, la mémoire et la puce graphique. Vos réglages ne sont pas touchés.

## Comment c'est fait

| Dossier | Rôle |
|---|---|
| `packages/protocol` | Le contrat : ce que la voiture et le poste disent, ce qu'on peut leur demander |
| `apps/screen` | L'écran (Vue, three.js, MapLibre) |
| `apps/simulator` | La fausse voiture, le faux poste Android et le banc d'essai |
| `apps/assistant` | Le relais de l'assistant vocal |
| `apps/mirror` | Le miroir des zones de danger, à installer sur son propre serveur |

L'écran ne connaît que le protocole : il ne sait pas que la voiture est simulée. Rien ici ne touche aux clés, à l'antidémarrage, au codage ni au flash des calculateurs. Les règles du code sont dans [AGENTS.md](AGENTS.md).

## Données et marques

Carte, lieux et routes : © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), tuiles [Protomaps](https://protomaps.com). Adresses : [Base Adresse Nationale](https://adresse.data.gouv.fr) (Licence Ouverte 2.0). Itinéraires : [Valhalla](https://github.com/valhalla/valhalla). Zones de danger : ministère de l'Intérieur (Licence Ouverte 2.0) ou Lufop (ODbL). Dictée à bord : [TinyASR](https://github.com/dkaraush/tinyasr) et son modèle (Apache 2.0), appris surtout sur [YODAS](https://huggingface.co/datasets/espnet/yodas3) (CC BY 3.0), avec [Silero VAD](https://github.com/snakers4/silero-vad) (MIT).

Projet personnel, sans aucun lien avec BMW, Apple, Google ni Spotify, dont les noms et logos appartiennent à leurs propriétaires.

Le code est sous [licence MIT](LICENSE). Les données, polices et modèles gardent la leur.
