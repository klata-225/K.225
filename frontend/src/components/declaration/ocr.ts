/**
 * Lecture automatique simulée (OCR) : renvoie des identités de démonstration
 * qui correspondent aux déclarations initiales, pour déclencher un matching.
 */
export function getSimulatedOcrDetails(typeId: string, description = '') {
  const nameRegex = /(?:nom|mr|mme|mlle|de)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)+)/i;
  const match = description.match(nameRegex);
  if (match?.[1] && match[1].trim().length > 5) {
    return { name: match[1].trim(), number: `CI-${Math.floor(100000 + Math.random() * 900000)}` };
  }

  switch (typeId) {
    case 'cni':
      return { name: 'Yao Kouassi Stéphane', number: 'C001299200424', birthDate: '1997-09-15', birthPlace: 'Abidjan' };
    case 'passport':
      return { name: 'Aicha Kone', number: 'AA0095842', extraField1: "Côte d'Ivoire" };
    case 'license':
      return { name: 'Koffi Konan Jean-Pierre', number: 'CI-07-98442', extraField1: 'B' };
    default:
      return { name: 'Awa Coulibaly', number: 'B012345678', extraField1: 'Ecobank' };
  }
}
