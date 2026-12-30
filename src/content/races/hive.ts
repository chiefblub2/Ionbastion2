import { parseMap } from "../maps";
import { type Race, cast, g } from "../race";

const GULLET = parseMap(
  "gullet",
  "The Gullet",
  `
  ##..o...###...o..###
  #.................^#
  N=====....======....
  ..^..=..n.=....=..o.
  .....=....=.^..=....
  .o.n.=.^..=..n.===..
  ...===....=.o....=..
  ...=...o..==.....=..
  ...=.^.....=.^.n.=..
  ...=..n....=.....C..
  .o.=========.....#.#
  #....^...n....o....#
  ###..o..##....##.###
  `,
  "hive",
);

const MARROW = parseMap(
  "marrow-works",
  "Marrow Works",
  `
  ###..o...##....o..##
  #..................#
  ..=====...^.=====...
  ..=.o.=.o...=...=.o.
  N==.^.=..====.^n=...
  ......=..=.n....=...
  .o..n.=.n=...====...
  ......=..=.^.=o.....
  ......=..=o..=n...o.
  ....^.====...=......
  .......n.....=====C.
  #..o............^...
  ##......##.o....#.##
  `,
  "hive",
);

const OSSUARY = parseMap(
  "ossuary",
  "The Ossuary",
  `
  ###..o....##..o...##
  #............^.....#
  ..=========.=====...
  ..=on..^..=.=.n.=...
  ..=..======.=...=.o.
  N==..=.n...o=.===...
  .....=..=====.=.....
  ...^.=o.=.n...=^....
  .o...====..^.n=...o.
  ......n..======.n...
  .......^.=..o.......
  #...o....========C..
  ##....##......o...##
  `,
  "hive",
);

const CORTEX = parseMap(
  "cortex",
  "The Cortex",
  `
  ###...o...#...o...##
  #..................#
  .o.======..=======..
  ...=..n.=.n=...n.=..
  N===.^..=..=.^.o.=.o
  .....o..=^.=..====..
  ..=======..=o.=.n...
  ..=.n......=.n=^..o.
  ..=...^..o.=..====..
  ..=.o....n.=.....=..
  ..==========.....C..
  #............^o.....
  ##.....o.##.......##
  `,
  "hive",
);

const HEALTH = [
  [800, 1140, 1600, 1940, 2570, 3010, 3730, 4460],
  [950, 1410, 1860, 2380, 2900, 3270, 3800, 4540, 5220],
  [1100, 1480, 1990, 2450, 3100, 3730, 4010, 4760, 5500],
  [1310, 1950, 2670, 2970, 3870, 4410, 4990],
];
/** Who comes in each wave: the usual list of every stage, then the others. */
const CASTS = [
  cast(HEALTH[0], [
    [["larva"], ["shade", "larva"], ["ravager", "larva"], ["carrier", "shade"], ["ravager", "boneguard"], ["shade", "boneguard"], ["carrier", "ravager"], ["ravager", "shade", "boneguard"]],
    [["shade"], ["ravager", "larva"], ["shade", "larva"], ["boneguard", "ravager"], ["carrier", "shade"], ["ravager", "larva"], ["boneguard", "shade"], ["carrier", "ravager", "larva"]],
    [["carrier"], ["larva", "shade"], ["ravager"], ["ravager", "boneguard"], ["carrier", "larva"], ["shade", "boneguard"], ["ravager", "larva"], ["shade", "carrier", "boneguard"]],
  ]),
  cast(HEALTH[1], [
    [
      ["ravager"], ["carrier", "larva"], ["shade", "boneguard"], ["carrier", "ravager"], ["boneguard", "shade"], ["shade", "carrier"],
      ["ravager", "boneguard", "larva"], ["carrier", "boneguard"], ["ravager", "carrier", "shade"],
    ],
    [
      ["shade"], ["carrier", "larva"], ["ravager", "larva"], ["carrier", "shade"], ["ravager", "boneguard"], ["boneguard", "ravager"], ["shade", "carrier"],
      ["ravager", "boneguard"], ["carrier", "shade", "ravager"],
    ],
    [
      ["larva"], ["carrier", "shade"], ["ravager", "carrier"], ["boneguard", "shade"], ["carrier", "larva"], ["shade", "boneguard"], ["ravager", "carrier"],
      ["shade", "larva", "boneguard"], ["carrier", "boneguard", "ravager"],
    ],
  ]),
  cast(HEALTH[2], [
    [
      ["shade"], ["binder", "ravager"], ["binder", "boneguard"], ["carrier", "shade"], ["binder", "boneguard", "larva"], ["carrier", "ravager"],
      ["binder", "shade", "larva"], ["carrier", "ravager"], ["binder", "ravager", "boneguard", "carrier"],
    ],
    [
      ["ravager"], ["binder", "larva"], ["carrier", "larva"], ["binder", "shade", "boneguard"], ["carrier", "shade"], ["binder", "ravager"],
      ["carrier", "boneguard"], ["binder", "shade", "ravager"], ["binder", "carrier", "ravager", "larva"],
    ],
    [
      ["carrier"], ["binder", "shade"], ["ravager", "larva"], ["binder", "carrier", "ravager"], ["boneguard", "shade"], ["binder", "shade", "carrier"],
      ["ravager", "carrier"], ["binder", "boneguard", "shade"], ["binder", "shade", "ravager", "carrier"],
    ],
  ]),
  cast(HEALTH[3], [
    [["ravager", "larva"], ["binder", "shade"], ["carrier", "ravager"], ["binder", "boneguard", "ravager"], ["shade", "larva"], ["carrier", "ravager"], ["binder", "boneguard", "shade"]],
    [["shade", "larva"], ["ravager", "carrier"], ["binder", "shade", "boneguard"], ["carrier", "shade"], ["binder", "ravager"], ["carrier", "boneguard"], ["binder", "carrier", "shade"]],
    [["carrier"], ["binder", "shade", "larva"], ["ravager", "boneguard"], ["carrier", "shade"], ["binder", "boneguard", "ravager"], ["carrier", "larva"], ["binder", "shade", "boneguard"]],
  ], [
    [g("hivemind", 1, 1), g("ravager", 5, 5, 6), g("shade", 10, 2.4, 12)],
    [g("hivemind", 1, 1), g("carrier", 3, 8, 6), g("larva", 48, 0.6, 12)],
    [g("hivemind", 1, 1), g("carrier", 3, 8, 6), g("ravager", 5, 5, 12)],
  ]),
];

export const HIVE: Race = {
  id: "hive",
  name: "The Hive",
  boss: "hivemind",
  text: "Aliens get faster when hurt and share damage.",
  news: ["Towers on <b>nerve cells</b> ignore all alien resistances."],
  specials: { flying: ["carrier"], armored: ["boneguard"], fast: ["ravager", "larva"] },
  match: [[0.58, 1.02, 1.4, 0.79], [0.71, 0.8, 1.16, 1.14], undefined],
  stages: [GULLET, MARROW, OSSUARY, CORTEX].map((map, i) => ({ map, waves: CASTS[i][0], others: CASTS[i].slice(1) })),
};
