import type { Look } from '../gen/people';

/**
 * Everyone who speaks. Names marked (added) are not in the book: the book leaves these people unnamed,
 * and the game gives them names so they are people rather than roles. See docs/game-design/story.md, A6.
 */
const person = <T extends Record<string, { name: string; look: Look }>>(x: T) => x;
export const CAST = person({
  engineer: { name: 'Chief engineer', look: { skin: '#d69a7a', hair: '#8a7a66', moustache: '#8a7a66', shirt: '#e2d9bf', trousers: '#c4b48c', hat: 'topi', bulk: 1.1, height: 1.82, seed: 11 } },
  tirumal: { name: 'Tirumal', look: { skin: '#7a4a2e', hair: '#16110d', moustache: '#16110d', shirt: '#e4dcc6', dress: 'dhoti', trousers: '#ece5d2', hat: 'turban', hatColor: '#b8472f', height: 1.68, seed: 12 } },
  labourer: { name: 'Labourer', look: { skin: '#80502f', hair: '#16110d', shirt: '#b7a77e', dress: 'dhoti', trousers: '#d8cdb2', height: 1.7, seed: 13 } },
  labourer2: { name: 'Juma', look: { skin: '#4a2c1d', hair: '#120d0a', shirt: '#8c9a86', trousers: '#7b6a4b', boots: 'bare', belt: false, height: 1.75, seed: 14 } },
  guard: { name: 'Train guard', look: { skin: '#8d5a38', hair: '#1c1510', moustache: '#1c1510', shirt: '#39465a', trousers: '#39465a', hat: 'cap', hatColor: '#2b3648', dress: 'coat', height: 1.74, seed: 15 } },
  master: { name: 'Old station master', look: { skin: '#9a6a44', hair: '#6d655c', moustache: '#6d655c', shirt: '#3c4247', dress: 'coat', trousers: '#e6dec8', hat: 'cap', hatColor: '#20242a', height: 1.66, seed: 27 } },
  alvarez: { name: 'Alvarez', look: { skin: '#a8653f', hair: '#8c4a26', beard: '#a2552c', eyes: '#3f7fb0', shirt: '#7f7a5c', trousers: '#5e5340', hat: 'slouch', hatColor: '#6b5238', dress: 'coat', bulk: 1.12, height: 1.8, torn: true, seed: 16 } },
  hunter: { name: 'English hunter', look: { skin: '#dba583', hair: '#a08a66', moustache: '#a08a66', shirt: '#bba97c', trousers: '#8c7a52', hat: 'topi', satchel: true, height: 1.8, seed: 17 } },
  albuquerque: { name: 'Albuquerque', look: { skin: '#b0744e', hair: '#1a1411', moustache: '#1a1411', shirt: '#efe7d2', trousers: '#3d3833', hat: 'slouch', hatColor: '#d9c9a0', bulk: 1.22, height: 1.88, braces: true, seed: 18 } },
  trader: { name: 'Indian shopkeeper', look: { skin: '#a06b45', hair: '#1c1613', moustache: '#1c1613', shirt: '#eee8d8', dress: 'dhoti', hat: 'turban', hatColor: '#c7632f', seed: 19 } },
  boatman: { name: 'Baraka', look: { skin: '#452818', hair: '#100b08', shirt: '#4f7385', trousers: '#c9b98e', boots: 'bare', belt: false, hat: 'fez', hatColor: '#8e2d26', height: 1.77, seed: 20 } },
  herder: { name: 'Lemayian', look: { skin: '#4d2e1f', dress: 'shuka', shirt: '#a8322a', height: 1.86, bulk: 0.92, seed: 21 } },
  elder: { name: 'Matabele elder', look: { skin: '#4a2b1d', hair: '#8b8680', dress: 'loin', fur: true, hat: 'feathers', height: 1.83, seed: 22 } },
  warrior: { name: 'Matabele warrior', look: { skin: '#43271a', hair: '#120d0a', dress: 'loin', fur: true, hat: 'feathers', height: 1.87, bulk: 1.05, seed: 23 } },
  warrior2: { name: 'Matabele warrior', look: { skin: '#4c2d1d', hair: '#120d0a', dress: 'loin', fur: true, height: 1.8, seed: 24 } },
  surveyor: { name: 'Surveyor', look: { skin: '#d99f7c', hair: '#5d4630', beard: '#5d4630', shirt: '#c9bd98', trousers: '#7f7050', hat: 'slouch', hatColor: '#8d7a54', satchel: true, height: 1.8, seed: 25 } },
  bearer: { name: 'Themba', look: { skin: '#47291b', hair: '#110c09', shirt: '#a18a5e', trousers: '#6f6148', boots: 'bare', belt: false, height: 1.78, seed: 26 } },
  merchant: { name: 'Shopkeeper', look: { skin: '#a3704a', hair: '#57504a', beard: '#57504a', shirt: '#ece6d6', trousers: '#ded5bd', dress: 'coat', hat: 'fez', hatColor: '#2c2a31', bulk: 1.12, height: 1.72, seed: 28 } },
  editor: { name: 'Newspaper editor', look: { skin: '#dba886', hair: '#7a5336', moustache: '#7a5336', shirt: '#e8e1cf', trousers: '#4b4a50', braces: true, height: 1.76, seed: 29 } },
  consul: { name: 'Italian consul', look: { skin: '#cf9a74', hair: '#2a211c', moustache: '#2a211c', shirt: '#34363f', dress: 'coat', trousers: '#34363f', height: 1.74, seed: 30 } },
  doctor: { name: 'Dr Fitzgerald', look: { skin: '#e0ae90', hair: '#b9b2a4', beard: '#b9b2a4', shirt: '#6f6a5a', dress: 'coat', trousers: '#5a5546', height: 1.79, seed: 31 } },
  waiter: { name: 'Cook', look: { skin: '#8a5836', hair: '#17110d', moustache: '#17110d', shirt: '#f1ecdf', dress: 'dhoti', trousers: '#f1ecdf', height: 1.69, seed: 32 } },
});
export type CastId = keyof typeof CAST;
