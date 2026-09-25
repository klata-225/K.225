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

/** Poste tel qu'il est proposé au citoyen et à l'agent : un nom unique et une adresse. */
export interface StationOption {
  id: string;
  name: string;
  address: string;
  /** Guichet ouvert le samedi et le dimanche matin */
  openWeekend?: boolean;
  city?: string;
}
