import { Demande, DeclarationPerte, DeclarationDecouverte, Position, User } from '../types';

/** Deux numéros désignent la même ligne, quelle que soit leur écriture. */
export const samePhone = (a?: string, b?: string) => {
  if (!a || !b) return false;
  const digits = (value: string) => value.replace(/\D/g, '').slice(-8);
  const left = digits(a);
  return left.length >= 8 && left === digits(b);
};

/**
 * De quel côté du dossier se trouve cette personne.
 * Le rôle appartient au dossier, jamais au compte.
 */
export const positionIn = (dossier: Demande, user: User | null): Position | null => {
  if (!user) return null;
  if (samePhone(dossier.loserPhone, user.phone)) return 'PROPRIETAIRE';
  if (samePhone(dossier.inventeurPhone, user.phone)) return 'INVENTEUR';
  return null;
};

/** Les dossiers où je suis le propriétaire de la pièce. */
export const myOwnerDossiers = (demandes: Demande[], user: User | null) =>
  demandes.filter(d => positionIn(d, user) === 'PROPRIETAIRE');

/** Les dossiers où c'est moi qui ai trouvé la pièce. */
export const myFinderDossiers = (demandes: Demande[], user: User | null) =>
  demandes.filter(d => positionIn(d, user) === 'INVENTEUR');

/** Tous mes dossiers, des deux côtés. */
export const myDossiers = (demandes: Demande[], user: User | null) =>
  demandes.filter(d => positionIn(d, user) !== null);

/** Mes déclarations de perte : celles de mon compte et celles laissées sous mon numéro. */
export const myLossDeclarations = (declarations: DeclarationPerte[], user: User | null) =>
  user ? declarations.filter(d => d.userId === user.id || samePhone(d.ownerPhone, user.phone)) : [];

/** Mes déclarations de trouvaille. */
export const myFoundDeclarations = (declarations: DeclarationDecouverte[], user: User | null) =>
  user ? declarations.filter(d => d.userId === user.id || samePhone(d.finderPhone, user.phone)) : [];

/**
 * Étape du dossier, commune aux deux côtés.
 * 1 accès à accorder · 2 à payer · 3 déposée au poste · 4 rendue
 */
export const stepOf = (d: Demande) => {
  if (d.isReleased) return 4;
  if (d.isDeposited) return 3;
  if (d.isPaid) return 2;
  return 1;
};

export const STEP_LABELS = ['Vérification', 'Paiement', 'Au commissariat', 'Rendue'];
