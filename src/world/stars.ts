/** Bright stars by right ascension (hours), declination (degrees) and brightness (0..1). */
export interface Constellation { name: string; note: string; stars: [number, number, number][]; lines: [number, number][] }
export const CONSTELLATIONS: Constellation[] = [
  { name: 'Orion, the Hunter', note: 'His belt lies on the celestial equator, so it rises due east and sets due west.',
    stars: [[5.92, 7.4, 1], [5.24, -8.2, 1], [5.42, 6.35, 0.8], [5.8, -9.67, 0.7], [5.68, -1.94, 0.8], [5.6, -1.2, 0.8], [5.53, -0.3, 0.75]],
    lines: [[0, 2], [0, 4], [2, 6], [4, 5], [5, 6], [4, 3], [6, 1], [3, 1]] },
  { name: 'Saptarshi, the Great Bear', note: 'The Seven Sages stand low in the north. They stand over my village too.',
    stars: [[11.06, 61.75, 0.9], [11.03, 56.38, 0.8], [11.9, 53.69, 0.75], [12.26, 57.03, 0.6], [12.9, 55.96, 0.9], [13.4, 54.93, 0.8], [13.79, 49.31, 0.9]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  { name: 'Cassiopeia', note: 'The bent W turns around the north.',
    stars: [[0.675, 56.54, 0.8], [0.153, 59.15, 0.8], [0.945, 60.72, 0.85], [1.43, 60.24, 0.7], [1.906, 63.67, 0.6]],
    lines: [[1, 0], [0, 2], [2, 3], [3, 4]] },
  { name: 'Scorpio', note: 'Red Antares is its heart. It climbs the south-eastern sky.',
    stars: [[16.49, -26.43, 1], [16.09, -19.8, 0.7], [16.005, -22.62, 0.7], [15.98, -26.1, 0.6], [16.35, -25.6, 0.6], [16.6, -28.2, 0.6], [16.836, -34.3, 0.75],
      [16.86, -38.05, 0.6], [16.9, -42.36, 0.6], [17.2, -43.24, 0.6], [17.62, -43, 0.8], [17.79, -40.1, 0.6], [17.7, -39, 0.7], [17.56, -37.1, 0.9]],
    lines: [[1, 2], [2, 3], [2, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]] },
  { name: 'The Southern Cross', note: 'Follow its long arm four and a half lengths, then drop to the horizon: that is south.',
    stars: [[12.44, -63.1, 1], [12.795, -59.69, 0.95], [12.52, -57.11, 0.85], [12.25, -58.75, 0.6]], lines: [[0, 2], [1, 3]] },
];
export const BRIGHT: [number, number, number][] = [
  [6.75, -16.7, 1.3], [6.4, -52.7, 1.2], [14.26, 19.18, 1.1], [18.62, 38.78, 1.1], [14.66, -60.83, 1.2], [14.06, -60.37, 1], [13.42, -11.16, 0.9], [10.14, 11.97, 0.85],
  [4.6, 16.5, 0.95], [1.63, -57.24, 1], [22.96, -29.62, 0.95], [19.85, 8.87, 1], [7.65, 5.22, 1], [5.28, 46, 1], [7.58, 31.9, 0.8], [7.75, 28.03, 0.9], [20.69, 45.28, 0.85], [2.53, 89.26, 0.7],
];
