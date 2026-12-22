import type { MeasurementUnit, RecipeMethod } from './cocktail.models';

const numberFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function recipeMethodLabel(method: RecipeMethod): string {
  const labels: Record<RecipeMethod, string> = {
    SHAKER: 'Shaker',
    MIXING_GLASS: 'Verre à mélange',
    BUILD: 'Direct au verre',
    BLENDER: 'Blender',
  };

  return labels[method];
}

export function formatRecipeMeasurement(
  amount: number | null,
  unit: MeasurementUnit | null,
): string {
  if (unit === 'TOP_UP') {
    return 'Compléter';
  }

  if (amount === null || unit === null) {
    return 'Selon besoin';
  }

  if (unit === 'ML') {
    return `${numberFormatter.format(amount / 10)} cl`;
  }

  const amountLabel = numberFormatter.format(amount);

  const unitLabels: Record<Exclude<MeasurementUnit, 'ML' | 'TOP_UP'>, string> = {
    G: 'g',
    PIECE: amount > 1 ? 'pièces' : 'pièce',
    LEAF: amount > 1 ? 'feuilles' : 'feuille',
    SPRIG: amount > 1 ? 'brins' : 'brin',
    DASH: amount > 1 ? 'traits' : 'trait',
    DROP: amount > 1 ? 'gouttes' : 'goutte',
    BAR_SPOON: amount > 1 ? 'cuillères de bar' : 'cuillère de bar',
    TEASPOON: 'c. à c.',
    TABLESPOON: 'c. à s.',
    SCOOP: amount > 1 ? 'boules' : 'boule',
    PINCH: amount > 1 ? 'pincées' : 'pincée',
  };

  return `${amountLabel} ${unitLabels[unit]}`;
}
