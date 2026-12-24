import type { BotanicalCategory, BotanicalItem, ExtractionModeId } from '../types/infusion';

export const CATEGORY_LABELS: Record<BotanicalCategory, string> = {
  fruta_fresca: 'Fruta fresca',
  raiz_fresco: 'Raiz / Fresco',
  seco_especiaria: 'Seco / Especiaria',
};

export interface ExtractionPreset {
  id: Exclude<ExtractionModeId, 'custom'>;
  label: string;
  shortLabel: string;
  factor: number;
}

export const EXTRACTION_PRESETS: ExtractionPreset[] = [
  {
    id: 'longa_100',
    label: 'Fruta fresca cortada/amassada (maceração longa)',
    shortLabel: 'Cortada / longa',
    factor: 100,
  },
  {
    id: 'curta_80',
    label: 'Fruta fresca inteira ou infusão curta',
    shortLabel: 'Inteira / curta',
    factor: 80,
  },
  {
    id: 'seco_0',
    label: 'Seco, casca fina ou especiaria',
    shortLabel: 'Seco / casca',
    factor: 0,
  },
];

export function defaultExtractionForCategory(category: BotanicalCategory): {
  mode: ExtractionModeId;
  factor: string;
} {
  if (category === 'seco_especiaria') {
    return { mode: 'seco_0', factor: '0' };
  }
  return { mode: 'longa_100', factor: '100' };
}

export const DEFAULT_BOTANICALS: BotanicalItem[] = [
  {
    id: 'factory-butia',
    name: 'Butiá',
    category: 'fruta_fresca',
    defaultMoisture: 84,
    defaultUsablePulp: 100,
    notes: 'Coleta urbana / polpa fibrosa aromática',
    isFactory: true,
  },
  {
    id: 'factory-pitanga',
    name: 'Pitanga',
    category: 'fruta_fresca',
    defaultMoisture: 85,
    defaultUsablePulp: 100,
    notes: 'Usar inteira madura ou levemente aberta',
    isFactory: true,
  },
  {
    id: 'factory-goiaba',
    name: 'Goiaba',
    category: 'fruta_fresca',
    defaultMoisture: 81,
    defaultUsablePulp: 100,
    notes: 'Cortada em cubos ou fatias',
    isFactory: true,
  },
  {
    id: 'factory-araca',
    name: 'Araçá',
    category: 'fruta_fresca',
    defaultMoisture: 82,
    defaultUsablePulp: 100,
    notes: 'Amarelo ou vermelho de quintal',
    isFactory: true,
  },
  {
    id: 'factory-bergamota',
    name: 'Bergamota / Mexerica',
    category: 'fruta_fresca',
    defaultMoisture: 87,
    defaultUsablePulp: 100,
    notes: 'Gomos sem sementes; remover parte branca',
    isFactory: true,
  },
  {
    id: 'factory-limao',
    name: 'Limão',
    category: 'fruta_fresca',
    defaultMoisture: 89,
    defaultUsablePulp: 100,
    notes: 'Taiti, cravo ou siciliano (polpa/suco)',
    isFactory: true,
  },
  {
    id: 'factory-laranja',
    name: 'Laranja',
    category: 'fruta_fresca',
    defaultMoisture: 87,
    defaultUsablePulp: 100,
    notes: 'Gomos frescos ou rodelas finas',
    isFactory: true,
  },
  {
    id: 'factory-amora',
    name: 'Amora',
    category: 'fruta_fresca',
    defaultMoisture: 88,
    defaultUsablePulp: 100,
    notes: 'Alta liberação de cor e umidade',
    isFactory: true,
  },
  {
    id: 'factory-jabuticaba',
    name: 'Jabuticaba',
    category: 'fruta_fresca',
    defaultMoisture: 84,
    defaultUsablePulp: 100,
    notes: 'Furar ou amassar levemente a casca',
    isFactory: true,
  },
  {
    id: 'factory-manga',
    name: 'Manga',
    category: 'fruta_fresca',
    defaultMoisture: 83,
    defaultUsablePulp: 100,
    notes: 'Polpa firme cortada em cubos',
    isFactory: true,
  },
  {
    id: 'factory-maracuja',
    name: 'Maracujá polpa',
    category: 'fruta_fresca',
    defaultMoisture: 73,
    defaultUsablePulp: 100,
    notes: 'Polpa com sementes (peso líquido sem casca)',
    isFactory: true,
  },
  {
    id: 'factory-carambola',
    name: 'Carambola',
    category: 'fruta_fresca',
    defaultMoisture: 91,
    defaultUsablePulp: 100,
    notes: 'Fruta muito aquosa; fatiar em estrelas',
    isFactory: true,
  },
  {
    id: 'factory-gengibre',
    name: 'Gengibre fresco',
    category: 'raiz_fresco',
    defaultMoisture: 79,
    defaultUsablePulp: 100,
    notes: 'Fatiado fino ou ralado',
    isFactory: true,
  },
  {
    id: 'factory-cascas-citricas',
    name: 'Cascas cítricas sem parte branca',
    category: 'seco_especiaria',
    defaultMoisture: 0,
    defaultUsablePulp: 100,
    notes: 'Apenas flavedo (óleo essencial, sem diluição)',
    isFactory: true,
  },
  {
    id: 'factory-especiarias-ervas',
    name: 'Especiarias e ervas secas',
    category: 'seco_especiaria',
    defaultMoisture: 0,
    defaultUsablePulp: 100,
    notes: 'Cravo, canela, anis, hibisco seco, louro etc.',
    isFactory: true,
  },
];
