/** Documents the player can read. The wording is new; the facts are those of the book. */
export type PaperId = 'letter' | 'gattiletter' | 'news' | 'fitzgerald';
export const PAPERS: Record<PaperId, { title: string; body: string[] }> = {
  letter: { title: 'Alvarez’s papers', body: ['A mining diploma, passed with honours. He never mentioned it.', 'A sketch map of the Richtersveld in two hands. One is signed J. Carter. The other is marked D. A.', 'On the back, in the second hand: “The stream of the yellow stones rises inside the mountain. J. would not say where. Now he cannot.”'] },
  gattiletter: { title: 'The letter of Attilio Gatti', body: ['“To whoever finds me. I have one night left, I think, so I will be short. I am Attilio Gatti of Florence, twenty-six years old. My mother’s house stands above a small lake, with lemon trees.',
    '“Our ship was lost on the west coast and seven of us came ashore. The people of the forest took us in, and told us of a place in the mountains where the stones shine. They would not guide us. They said something keeps it.',
    '“Two died on the way. I found the place. A river is born there, inside a cave without end. The pebbles in its bed are four-sided, clear, a little green and a little yellow. They are diamonds. I walked on them as one walks on gravel.',
    '“The keeper I saw once, at the edge of my torch. I will not describe it. It did not like the fire.',
    '“I went in again with the others and could not find the way. They thought I was hiding it, and came at me with knives. I had a sword. None of them is alive. The wound they gave me has gone bad. My donkey died two days ago. I have carried his water here, and I cannot carry it further.',
    '“In my boots there are five stones. They are yours. I ask one thing for them. Bury me as a Christian. Then go home, if you have one.”', '“March, I believe. 1880.”'] },
  news: { title: 'Salisbury Daily Chronicle', body: ['A LONELY INDIAN FOUND IN THE DESERT', 'National Park survey party’s singular experience. Dying of thirst and exhaustion. His strange story.',
    'The photograph shows a man asleep in a hospital bed with his mouth open. The story under it has two lions in it, a cannibal king, and a speech about the Empire. Shankar does not remember making a speech.'] },
  fitzgerald: { title: 'From the South Rhodesian Museum, Salisbury', body: ['“Dear Shankar,', '“I promised to tell you what I made of your three-toed visitor. I have been through our files, and yours is not the only account. One was sent us by a careful naturalist, who died before he could publish it.',
    '“My own belief is that you met an ape. Something near to the gorilla, but larger and a good deal worse tempered, living high in the rain forest where nobody goes. There cannot be many left. Only a very lucky traveller sees one, and I suspect that his danger is in proportion to his luck.',
    '“I congratulate you on both your luck and your pluck.', '“Yours sincerely, J. G. Fitzgerald.”'] },
};
