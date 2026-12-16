/** Documents the player can read. The wording is new; the facts are those of the book. */
export const PAPERS: Record<'letter' | 'gattiletter', { title: string; body: string[] }> = {
  letter: { title: 'Alvarez’s papers', body: ['A mining diploma, passed with honours. He never mentioned it.', 'A sketch map of the Richtersveld in two hands. One is signed J. Carter. The other is marked D. A.', 'On the back, in the second hand: “The stream of the yellow stones rises inside the mountain. J. would not say where. Now he cannot.”'] },
  gattiletter: { title: 'The letter of Attilio Gatti', body: ['“To whoever finds me. I am Attilio Gatti of Florence, twenty-six years old. Our ship was lost on the west coast, and a few of us walked inland.',
    '“In the mountains to the north I found a cave where a river is born. There are stones lying in its bed, clear and greenish yellow, with four sides. They are diamonds. I walked on them as one walks on gravel. I went back to find the place again, and could not.',
    '“Something lives in that cave. I saw it only dimly, beyond my torch. It did not like the fire.', '“My companions learned what I had found, and they came at me with knives. I killed two and ran into the desert. The wound has not closed.',
    '“Five of the stones are in my boots. They are yours. I ask for one thing only: bury me as a Christian.”'] },
};
