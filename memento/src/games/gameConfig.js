export const GRID_MODE_OPTIONS = [
  { id: 'schulte', label: 'Classic Search' },
  { id: 'recall', label: 'Memory Flip' },
];

export const FISH_MODE_OPTIONS = [
  { id: 'forward', label: 'Forward Sequence' },
  { id: 'reverse', label: 'Reverse Sequence' },
];

export const PAIR_THEME_OPTIONS = [
  { id: 'shapes', label: 'Shapes' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'letters', label: 'Letters' },
];

export const PAIR_BOARD_OPTIONS = [
  { id: '4x3', label: '4×3' },
  { id: '4x4', label: '4×4' },
  { id: '6x4', label: '6×4' },
];

export const FISH_START_LENGTH_OPTIONS = [3, 4, 5];

export const GRID_SIZE_OPTIONS = [15, 25, 40, 50];
export const NARROW_GRID_SIZE_OPTIONS = [15, 25, 40];

export function getGridSizeOptions(viewportWidth) {
  return viewportWidth > 0 && viewportWidth < 360
    ? NARROW_GRID_SIZE_OPTIONS
    : GRID_SIZE_OPTIONS;
}

export const MODES_BY_GAME = {
  number_grid: [
    'schulte_15', 'schulte_25', 'schulte_40', 'schulte_50',
    'recall_15', 'recall_25', 'recall_40', 'recall_50',
  ],
  glow_fish: ['corsi_forward', 'corsi_reverse'],
  pair_match: [
    'shapes_4x3', 'shapes_4x4', 'shapes_6x4',
    'numbers_4x3', 'numbers_4x4', 'numbers_6x4',
    'letters_4x3', 'letters_4x4', 'letters_6x4',
  ],
  stroop_test: [
    'classic_15', 'classic_25', 'classic_40',
    'incongruent_15', 'incongruent_25', 'incongruent_40',
  ],
};

export function formatModeLabel(mode) {
  if (!mode) return '';
  if (mode === 'corsi_forward') return 'Forward Sequence';
  if (mode === 'corsi_reverse') return 'Reverse Sequence';

  const [prefix, suffix] = mode.split('_');
  if (prefix === 'schulte') return `Classic Search · ${suffix} Tiles`;
  if (prefix === 'recall') return `Memory Flip · ${suffix} Tiles`;
  if (prefix === 'classic') return `Classic Mix · ${suffix} Trials`;
  if (prefix === 'incongruent') return `All Incongruent · ${suffix} Trials`;
  if (['shapes', 'numbers', 'letters'].includes(prefix) && suffix) {
    const label = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    return `${label} · ${suffix.replace('x', '×')}`;
  }
  return mode;
}
