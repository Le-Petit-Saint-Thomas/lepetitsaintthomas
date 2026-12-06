interface GCell {
  aspect: number;
  flex?: number;
}

interface GRow {
  cells: GCell[];
  pct?: 100 | 80 | 50;
  align?: 'left' | 'center' | 'right';
}

/** Tile the seven editorial row shapes while preserving every image index. */
const PATTERN: GRow[] = [
  { align: 'left', cells: [{ aspect: 1.514 }], pct: 100 },
  {
    cells: [
      { aspect: 1.18, flex: 50 },
      { aspect: 0.784, flex: 50 },
    ],
  },
  { align: 'left', cells: [{ aspect: 1.515 }], pct: 80 },
  { align: 'center', cells: [{ aspect: 0.825 }], pct: 50 },
  {
    cells: [
      { aspect: 1.18, flex: 40 },
      { aspect: 0.942, flex: 60 },
    ],
  },
  { align: 'right', cells: [{ aspect: 1.515 }], pct: 80 },
  {
    cells: [
      { aspect: 0.942, flex: 60 },
      { aspect: 1.18, flex: 40 },
    ],
  },
];

export const buildGalleryRows = (
  count: number
): (GRow & { startIndex: number })[] => {
  const rows: (GRow & { startIndex: number })[] = [];
  let placed = 0;
  let p = 0;

  while (placed < count) {
    const tmpl = PATTERN[p % PATTERN.length];
    const remaining = count - placed;

    if (tmpl.cells.length <= remaining) {
      rows.push({ ...tmpl, startIndex: placed });
      placed += tmpl.cells.length;
    } else {
      // Only a 2-up template can overshoot (remaining === 1): collapse to a solo.
      rows.push({
        align: 'left',
        cells: [{ aspect: tmpl.cells[0].aspect }],
        pct: 100,
        startIndex: placed,
      });
      placed += 1;
    }

    p += 1;
  }

  return rows;
};
