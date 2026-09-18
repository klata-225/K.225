export interface PoliceStation {
  id: string;
  nom: string;
  commune: string;
  adresse: string;
  telephone: string;
  horairesSemaine: string;
  horairesWeekEnd: string;
  ouvert: boolean;
}

export const STATIONS: PoliceStation[] = [
  {
    id: 'POL-01',
    nom: '1er Arrondissement',
    commune: 'Plateau',
    adresse: 'Avenue Delafosse, à côté du Trésor public',
    telephone: '+225 27 20 21 21 00',
    horairesSemaine: '07h30 – 17h30',
    horairesWeekEnd: '08h00 – 12h00',
    ouvert: true,
  },
  {
    id: 'POL-12',
    nom: '12ème Arrondissement',
    commune: 'Cocody (Deux Plateaux)',
    adresse: 'Boulevard Latrille, face au Sococé',
    telephone: '+225 27 22 41 33 11',
    horairesSemaine: '07h30 – 17h30',
    horairesWeekEnd: 'Fermé (urgences : 111)',
    ouvert: true,
  },
  {
    id: 'POL-02',
    nom: '2ème Arrondissement',
    commune: 'Treichville',
    adresse: 'Rue 12, près de la clinique Hôtel-Dieu',
    telephone: '+225 27 21 24 18 18',
    horairesSemaine: '07h30 – 17h30',
    horairesWeekEnd: '08h00 – 12h00',
    ouvert: true,
  },
  {
    id: 'POL-16',
    nom: '16ème Arrondissement',
    commune: 'Yopougon',
    adresse: 'Secteur Selmer, près de la mairie annexe',
    telephone: '+225 27 23 45 60 99',
    horairesSemaine: '07h30 – 17h30',
    horairesWeekEnd: 'Fermé',
    ouvert: false,
  },
  {
    id: 'POL-04',
    nom: '4ème Arrondissement',
    commune: 'Zone 4, Marcory',
    adresse: 'Rue Pierre et Marie Curie',
    telephone: '+225 27 21 25 32 32',
    horairesSemaine: '07h30 – 18h00',
    horairesWeekEnd: '09h00 – 13h00',
    ouvert: true,
  },
  {
    id: 'POL-03',
    nom: '3ème Arrondissement',
    commune: 'Adjamé',
    adresse: "Près de la mairie d'Adjamé et de la gare routière",
    telephone: '+225 27 20 37 12 14',
    horairesSemaine: '07h30 – 17h30',
    horairesWeekEnd: '08h00 – 12h00',
    ouvert: true,
  },
];

/** Poste tel qu'il est proposé au citoyen et à l'agent : un nom unique et une adresse. */
export interface StationOption {
  id: string;
  name: string;
  address: string;
}

/** Les postes partenaires où une pièce peut être déposée puis retirée. */
export const STATION_OPTIONS: StationOption[] = STATIONS.map(s => ({
  id: s.id,
  name: `${s.nom} - ${s.commune}`,
  address: s.adresse,
}));

/** Libellés seuls, pour les listes déroulantes. */
export const STATION_NAMES = STATION_OPTIONS.map(s => s.name);
