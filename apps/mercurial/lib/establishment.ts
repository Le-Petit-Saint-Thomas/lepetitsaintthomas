export class EstablishmentAccessError extends Error {
  constructor(message = "Accès refusé : cet identifiant n'appartient pas à l'établissement courant.") {
    super(message);
    this.name = "EstablishmentAccessError";
  }
}

export function assertEstablishmentScope(objectEstablishmentId: string | undefined, sessionEstablishmentId: string): void {
  if (!objectEstablishmentId || objectEstablishmentId !== sessionEstablishmentId) {
    throw new EstablishmentAccessError();
  }
}

export function scopedWhere(establishmentId: string): { establishmentId: string } {
  return { establishmentId };
}
