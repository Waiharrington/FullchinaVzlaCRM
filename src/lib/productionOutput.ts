import { normalizeForSearch } from './textFormat'

export type ProductionProteinType = 'pollo' | 'cerdo' | 'carne' | 'camaron' | 'jamon' | 'otro'

export interface ProductionOutputTarget {
  /** Nombre normalizado del ingrediente (und) del Food Truck que recibe las porciones. */
  name: string
  /** Nombre visible para el usuario. */
  label: string
}

/**
 * Decide a qué ingrediente del Food Truck se suman las porciones de un lote.
 * Una receta de porción de agridulce siempre alimenta "Pollo Agridulce",
 * sin importar el chip de proteína elegido; el resto sigue la proteína.
 */
export function resolveProductionOutput(
  proteinType: ProductionProteinType,
  portionRecipeName?: string | null,
): ProductionOutputTarget | null {
  if (portionRecipeName && normalizeForSearch(portionRecipeName).includes('agridulce')) {
    return { name: 'pollo agridulce', label: 'Pollo Agridulce' }
  }
  if (proteinType === 'pollo') return { name: 'pollo', label: 'Pollo' }
  if (proteinType === 'cerdo') return { name: 'chuleta', label: 'Chuleta' }
  if (proteinType === 'carne') return { name: 'carne', label: 'Carne' }
  return null
}
