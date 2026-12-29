import type { Tags } from './osm-reader'

export type PlaceKind = { label: string; also?: string[]; fame: number; fits(tags: Tags): boolean }

const has =
  (key: string, ...values: string[]) =>
  (tags: Tags) =>
    values.length ? values.includes(tags[key] ?? '') : key in tags
const kind = (label: string, fame: number, fits: PlaceKind['fits'], ...also: string[]): PlaceKind => ({ label, fame, fits, also })

/** Worth a drive. The others would double the size of the address book. */
const SHOPS = [
  ...'farm sports outdoor electronics computer variety_store toys baby_goods books'.split(' '),
  ...'musical_instrument motorcycle bicycle boat'.split(' '),
]

/** Which places of OpenStreetMap can be a destination, how they are called, and how much they matter (0..1). The first that fits wins. */
export const PLACE_KINDS: PlaceKind[] = [
  kind('Aéroport', 0.95, tags => tags.aeroway === 'aerodrome' && 'iata' in tags),
  kind('Aérodrome', 0.5, has('aeroway', 'aerodrome', 'heliport')),
  kind('Terminal', 0.7, has('aeroway', 'terminal'), 'aéroport'),
  kind('Métro', 0.6, tags => tags.railway === 'station' && tags.station === 'subway', 'station'),
  kind('Gare', 0.85, has('railway', 'station', 'halt'), 'rer', 'sncf'),
  kind('Tramway', 0.35, has('railway', 'tram_stop'), 'station'),
  kind('Gare routière', 0.5, has('amenity', 'bus_station')),
  kind('Centre commercial', 0.8, has('shop', 'mall')),
  kind('Grand magasin', 0.6, has('shop', 'department_store')),
  kind('Hôpital', 0.75, has('amenity', 'hospital'), 'chu', 'urgences'),
  kind('Clinique', 0.5, has('amenity', 'clinic')),
  kind('Parc d’attractions', 0.9, has('tourism', 'theme_park')),
  kind('Zoo', 0.7, has('tourism', 'zoo', 'aquarium')),
  kind('Musée', 0.65, has('tourism', 'museum')),
  kind('Château', 0.6, has('historic', 'castle')),
  kind('Monument', 0.6, has('historic', 'monument')),
  kind('Stade', 0.6, has('leisure', 'stadium')),
  kind('Site touristique', 0.5, has('tourism', 'attraction')),
  kind('Salle de spectacle', 0.55, has('amenity', 'theatre', 'events_venue', 'concert_hall', 'arts_centre'), 'théâtre'),
  kind('Parc des expositions', 0.7, has('amenity', 'exhibition_centre', 'conference_centre')),
  kind('Cinéma', 0.5, has('amenity', 'cinema')),
  kind('Mairie', 0.5, has('amenity', 'townhall'), 'hôtel de ville'),
  kind('Tribunal', 0.5, has('amenity', 'courthouse')),
  kind('Université', 0.55, has('amenity', 'university'), 'fac', 'campus'),
  kind('Enseignement supérieur', 0.45, has('amenity', 'college'), 'école'),
  kind('École', 0.2, has('amenity', 'school'), 'collège', 'lycée'),
  kind('Crèche', 0.2, has('amenity', 'kindergarten', 'childcare'), 'maternelle'),
  kind('Police', 0.4, has('amenity', 'police'), 'commissariat', 'gendarmerie'),
  kind('Pompiers', 0.3, has('amenity', 'fire_station'), 'caserne'),
  kind('Prison', 0.3, has('amenity', 'prison')),
  kind('Ambassade', 0.4, tags => tags.office === 'diplomatic' || tags.amenity === 'embassy', 'consulat'),
  kind('Service public', 0.35, has('office', 'government'), 'administration'),
  kind('Bibliothèque', 0.3, has('amenity', 'library'), 'médiathèque'),
  kind('La Poste', 0.25, has('amenity', 'post_office'), 'bureau de poste'),
  kind('Lieu de culte', 0.35, has('amenity', 'place_of_worship'), 'église', 'mosquée', 'synagogue', 'temple'),
  kind('Station-service', 0.3, has('amenity', 'fuel'), 'essence', 'carburant'),
  kind('Aire de service', 0.4, has('highway', 'services', 'rest_area'), 'aire de repos'),
  kind('Parking', 0.3, has('amenity', 'parking'), 'stationnement'),
  kind('Marché', 0.35, has('amenity', 'marketplace')),
  kind('Pharmacie', 0.25, has('amenity', 'pharmacy')),
  kind('Supermarché', 0.35, has('shop', 'supermarket', 'wholesale'), 'hypermarché', 'courses'),
  kind('Bricolage', 0.35, has('shop', 'doityourself', 'hardware', 'garden_centre', 'trade')),
  kind('Ameublement', 0.35, has('shop', 'furniture'), 'meubles'),
  kind('Garage', 0.3, has('shop', 'car_repair', 'tyres', 'car_parts'), 'pneus', 'mécanicien'),
  kind('Concession', 0.3, has('shop', 'car')),
  kind('Lavage auto', 0.25, has('amenity', 'car_wash')),
  kind('Contrôle technique', 0.25, has('amenity', 'vehicle_inspection')),
  kind('Vétérinaire', 0.2, has('amenity', 'veterinary')),
  kind('Hôtel', 0.3, has('tourism', 'hotel', 'hostel', 'motel')),
  kind('Camping', 0.3, has('tourism', 'camp_site', 'caravan_site')),
  kind('Golf', 0.4, has('leisure', 'golf_course')),
  kind('Base de loisirs', 0.45, has('leisure', 'water_park', 'marina', 'beach_resort')),
  kind('Patinoire', 0.35, has('leisure', 'ice_rink')),
  kind('Équipement sportif', 0.3, has('leisure', 'sports_centre', 'sports_hall', 'fitness_centre'), 'gymnase', 'piscine', 'salle de sport'),
  kind('Parc', 0.2, has('leisure', 'park', 'garden', 'nature_reserve'), 'jardin'),
  kind('Cimetière', 0.3, tags => tags.landuse === 'cemetery' || tags.amenity === 'grave_yard'),
  kind('Forêt', 0.35, tags => tags.landuse === 'forest' || tags.natural === 'wood', 'bois'),
  kind('Zone d’activité', 0.35, has('landuse', 'commercial', 'industrial', 'retail'), 'zone industrielle', 'zone commerciale'),
  kind('Quartier', 0.55, has('place', 'suburb', 'quarter', 'borough')),
  kind('Quartier', 0.35, has('place', 'neighbourhood')),
  kind('Localité', 0.4, has('place', 'village', 'town')),
  kind('Hameau', 0.25, has('place', 'hamlet')),
  kind('Restaurant', 0.2, has('amenity', 'restaurant')),
  kind('Restauration rapide', 0.2, has('amenity', 'fast_food'), 'fast food'),
  kind('Café', 0.15, has('amenity', 'cafe', 'bar', 'pub'), 'bar'),
  kind('Discothèque', 0.25, has('amenity', 'nightclub'), 'boîte de nuit'),
  kind('Banque', 0.15, has('amenity', 'bank')),
  kind('Boulangerie', 0.15, has('shop', 'bakery')),
  kind('Magasin', 0.2, has('shop', ...SHOPS)),
  kind('Tour', 0.5, tags => tags.man_made === 'tower' || (tags['building:levels'] !== undefined && Number(tags['building:levels']) >= 15)),
  kind('Entreprise', 0.15, has('office', 'company')),
  kind('Monument', 0.4, tags => 'wikidata' in tags && ('building' in tags || 'historic' in tags) && tags.historic !== 'memorial'),
]

/** Words that only say what a place is: `sacré-cœur` is nearly the whole name of the `basilique du Sacré-Cœur`. */
export const TYPE_WORDS = [
  ...'abbaye basilique cathedrale chapelle collegiale complexe conservatoire domaine espace groupe palais salle station'.split(' '),
  ...'rue avenue boulevard place allee chemin route impasse square cours quai passage sente sentier ruelle villa'.split(' '),
]

const ROADS = 'motorway trunk primary secondary tertiary unclassified residential living_street pedestrian service'.split(' ')
export const isNamedRoad = (tags: Tags) => 'name' in tags && ROADS.includes(tags.highway ?? '')
