// Keep the original block Z in the printed illustrations.
export const monogramPath = 'M0 0H140V42L46 198H140V240H0V198L94 42H0Z';

// The two curved strokes of the Z follow the bends of the homepage ribbon.
export const brandZ = 'M4 6C25 2 50 1 69 3C77 4 79 11 74 17L20 86C39 84 59 84 78 87L76 100C56 98 32 98 9 100C1 101 -2 94 3 87L58 15C40 14 22 16 5 19Z';
const roundO = 'M36.5 26C58.5 26 73 41 73 64C73 87 58.5 102 36.5 102C14.5 102 0 87 0 64C0 41 14.5 26 36.5 26ZM36.5 38C22.5 38 14.5 48.5 14.5 64C14.5 79.5 22.5 90 36.5 90C50.5 90 58.5 79.5 58.5 64C58.5 48.5 50.5 38 36.5 38Z';
export const wordmark = [
  { x: 0, path: brandZ },
  { x: 81, path: roundO },
  { x: 163, path: 'M0 100V28H13L14 40C19 31 28 26 39 26C56 26 65 37 65 55V100H51V58C51 45 46 38.5 35 38.5C22 38.5 14 48 14 62V100Z' },
  { x: 241, path: 'M0 100V1.5Q0 0 1.5 0H12.5Q14 0 14 1.5V59C32 56 41 40 46 28H61C56 42 48 53 36 61C49 69 59 85 65 100H49C42 85 31 71 14 70V100Z' },
  { x: 308, path: roundO },
  { x: 390, path: 'M0 100V28H13L14 42C18 32 27 26 41 27V41C23 40 14 48 14 66V100Z' },
];
