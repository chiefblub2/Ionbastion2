import { parseMap } from "../maps";
import { HEALTH, type Race, cast, g } from "../race";

const ICEFALL = parseMap(
  "icefall",
  "Icefall",
  `
  ###o#..##..#...#.###
  ................i...
  #......o....======..
  #...=====i..=....=..
  ....=i..=...=o...=.#
  #..o=...=...=..o.=..
  ....=...=.o.=....=.#
  ....=...=...=...i=..
  o...=..^=...=....=^.
  N====...=====..^.C..
  ....^......^......i.
  ........o...........
  ####...#.##.#o#..###
  `,
  "frost",
);

const HARBOR = parseMap(
  "frozen-harbor",
  "Frozen Harbor",
  `
  #####.#...N..##..###
  o....^..^.=.o.......
  #.........=......C..
  #.i========.^....=..
  #..=..o.i......^.=..
  ...=.............=..
  ...=...=======...=..
  ..o=...=^....=o..=.#
  ...=..i=..o..=...=..
  #.i=====.....=...=..
  o............=====..
  .....o........i...i.
  ###.....#.##.#...###
  `,
  "frost",
);

const CREVASSE = parseMap(
  "crevasse",
  "The Crevasse",
  `
  ####o....##...#.####
  .......^....i.^.....
  N===============.^..
  ...^...........=...o
  o....i..o......=....
  ..o=============....
  ...=....^......i...#
  o..=.......o........
  ...=======....====C.
  ..o.i....=o..i=..i..
  #........=....=....#
  .........======.....
  ###..............###
  `,
  "frost",
);

const HALL = parseMap(
  "winter-hall",
  "Winter Hall",
  `
  ###..##.#......#o###
  #.....^...o........o
  .^.=======..i...i...
  ...=.....=..=====...
  ...=.....=..=...=...
  .^.=o.====..=^..=o..
  N===..=.....=...=...
  ...i..=.....=...=..#
  o.....=.....=i..=i..
  ......=..o..=...=...
  ......=======^..C.o.
  ....o...^......i....
  ###.......#.#....###
  `,
  "frost",
);

/** Who comes in each wave: the usual list of every stage, then the others. */
const CASTS = [
  cast(HEALTH[0], [
    [
      ["frostling"], ["frostling", "stalker"], ["frostwing"], ["glacier", "frostling"], ["stalker", "frostwing"], ["glacier", "stalker"],
      ["frostling", "frostwing"], ["glacier", "stalker", "frostwing"],
    ],
    [["frostwing"], ["frostling"], ["stalker", "frostling"], ["frostwing", "stalker"], ["glacier"], ["frostling", "frostwing"], ["stalker", "glacier"], ["frostwing", "glacier", "frostling"]],
    [["stalker"], ["frostwing", "frostling"], ["glacier"], ["stalker"], ["frostwing", "glacier"], ["frostling", "stalker"], ["glacier", "frostwing"], ["stalker", "glacier", "frostling"]],
  ]),
  cast(HEALTH[1], [
    [
      ["frostling"], ["revenant"], ["stalker", "frostwing"], ["revenant", "glacier"], ["frostwing"], ["revenant", "stalker"], ["glacier", "frostling"],
      ["revenant", "frostwing"], ["glacier", "stalker", "revenant"],
    ],
    [
      ["frostwing"], ["frostling", "revenant"], ["glacier"], ["stalker", "frostling"], ["revenant", "frostwing"], ["glacier", "stalker"],
      ["revenant", "frostling"], ["frostwing", "stalker"], ["revenant", "glacier", "frostwing"],
    ],
    [
      ["stalker"], ["frostwing"], ["revenant", "frostling"], ["glacier", "frostwing"], ["stalker", "revenant"], ["frostling", "frostwing"],
      ["glacier", "revenant"], ["stalker"], ["revenant", "stalker", "frostwing"],
    ],
  ]),
  cast(HEALTH[2], [
    [
      ["revenant"], ["rimecaller", "frostling"], ["stalker", "frostwing"], ["rimecaller", "glacier"], ["revenant", "frostwing"], ["rimecaller", "stalker"],
      ["glacier", "revenant"], ["rimecaller", "frostling", "frostwing"], ["rimecaller", "glacier", "stalker", "revenant"],
    ],
    [
      ["frostling"], ["rimecaller", "stalker"], ["revenant", "glacier"], ["frostwing"], ["rimecaller", "revenant"], ["stalker", "glacier"],
      ["rimecaller", "frostwing"], ["frostling", "revenant"], ["rimecaller", "glacier", "stalker", "frostwing"],
    ],
    [
      ["frostwing"], ["rimecaller", "revenant"], ["frostling", "stalker"], ["rimecaller", "glacier"], ["stalker", "revenant"],
      ["rimecaller", "frostling", "frostwing"], ["glacier"], ["rimecaller", "stalker"], ["rimecaller", "revenant", "glacier", "frostwing"],
    ],
  ]),
  cast(HEALTH[3], [
    [
      ["stalker", "frostling"], ["rimecaller", "revenant"], ["frostwing"], ["glacier", "stalker"], ["rimecaller", "revenant", "frostling"],
      ["frostwing", "stalker"], ["rimecaller", "glacier", "revenant"],
    ],
    [["revenant"], ["rimecaller", "frostling"], ["glacier", "frostwing"], ["stalker", "revenant"], ["rimecaller", "stalker"], ["revenant", "glacier"], ["rimecaller", "frostwing", "frostling"]],
    [["frostwing"], ["rimecaller", "stalker"], ["revenant", "frostling"], ["glacier", "frostwing"], ["rimecaller", "revenant"], ["stalker", "glacier"], ["rimecaller", "revenant", "frostwing"]],
  ], [
    [g("warden", 1, 1), g("frostling", 22, 1.6, 6), g("stalker", 6, 5, 12)],
    [g("warden", 1, 1), g("revenant", 6, 4.5, 6), g("frostwing", 9, 3, 12)],
    [g("warden", 1, 1), g("glacier", 2, 10, 6), g("frostling", 28, 1.2, 12)],
  ]),
];

export const FROST: Race = {
  id: "frost",
  name: "The Frozen Reach",
  boss: "warden",
  text: "Aliens slow towers, leap forward and come back once.",
  news: ["Hits of towers on <b>ice cells</b> slow aliens."],
  specials: { flying: ["frostwing"], armored: ["glacier"], fast: ["frostling"] },
  match: [[0.61, 1.03, 1.36, 1.08], [0.68, 0.61, 0.9, 1.34], [0.91, 0.9, 0.85, 1.05]],
  stages: [ICEFALL, HARBOR, CREVASSE, HALL].map((map, i) => ({ map, waves: CASTS[i][0], others: CASTS[i].slice(1) })),
};
