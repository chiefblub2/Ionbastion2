import { parseMap } from "../maps";
import { HEALTH, type Race, cast, g } from "../race";

const GATE = parseMap(
  "cinder-gate",
  "Cinder Gate",
  `
  ##..o....##....^..##
  #..................#
  ..=======....=====..
  ..=..v..=.^..=...=..
  N==.....=....=.v.=.o
  ..^..o..=..o.=...=..
  ........=.o..=.^.=..
  #..^....=....=...=.#
  ....v...=..v.=...=..
  .o......======...=..
  #....^.........o.=C.
  #..o........^......#
  ###....##...o..#####
  `,
  "ember",
);

const SLAG = parseMap(
  "slag-works",
  "Slag Works",
  `
  ##..o...#..#...o..##
  #.................^#
  N==========.....^...
  ..v.......=.........
  ..^.====..=..=====..
  .o..=..=..=..=.v.=..
  ....=.o=..=.^=...=..
  .v..=..====..=.o.=..
  ....=..v.....=...=..
  ..^.=====.^..=...=.o
  o.......=..v.=...=..
  #...^...======..^=C.
  ###..o.......o..##.#
  `,
  "ember",
);

const SPAN = parseMap(
  "ashfall-span",
  "Ashfall Span",
  `
  ##.....o##...##..o##
  #..^..............^#
  ..=====...=======...
  ..=.v.=.^.=.....=.o.
  N==...=...=..^..=...
  ..^...=.o.=.=====...
  .o....=...=.=.v.....
  ....v.=...=.=....^..
  ..^...=.v.=.======..
  ......=====......=..
  #.o...........^..=C.
  #...^...o..v.......#
  ###....##....o..####
  `,
  "ember",
);

const CRUCIBLE = parseMap(
  "crucible",
  "The Crucible",
  `
  ##..##.o..####..o.##
  #..................#
  ..========..======..
  ..=..^...=..=.v..=..
  ..=.v..o.=..=....=.o
  N==......=..=.^..=..
  .....^...=..=....=..
  .o..======..==...=..
  ....=..v.....=...=..
  ..^.=....^.o.=.^.=..
  .v..==========...=..
  #.o...^...v....o.=C.
  ###..##..o.###..####
  `,
  "ember",
);

/** Who comes in each wave: the usual list of every stage, then the others. */
const CASTS = [
  cast(HEALTH[0], [
    [
      ["cinderling"], ["sparkmite", "cinderling"], ["slagback", "sparkmite"], ["emberwing", "magmaw"], ["slagback", "cinderling"], ["magmaw", "slagback"],
      ["emberwing", "cinderling"], ["slagback", "emberwing", "sparkmite"],
    ],
    [
      ["sparkmite"], ["cinderling", "sparkmite"], ["magmaw", "cinderling"], ["emberwing", "cinderling"], ["slagback", "emberwing"], ["magmaw", "emberwing"],
      ["cinderling", "sparkmite"], ["slagback", "magmaw", "cinderling"],
    ],
    [
      ["emberwing"], ["cinderling", "emberwing"], ["cinderling", "magmaw"], ["sparkmite", "slagback"], ["emberwing", "cinderling"], ["slagback", "cinderling"],
      ["magmaw", "emberwing"], ["slagback", "emberwing", "cinderling"],
    ],
  ]),
  cast(HEALTH[1], [
    [
      ["cinderling"], ["emberwing"], ["slagback", "sparkmite"], ["emberwing", "magmaw"], ["magmaw", "cinderling"], ["slagback", "emberwing"],
      ["slagback", "magmaw"], ["emberwing", "sparkmite"], ["slagback", "cinderling", "emberwing"],
    ],
    [
      ["sparkmite"], ["emberwing"], ["magmaw", "cinderling"], ["slagback", "emberwing"], ["magmaw", "cinderling"], ["slagback", "cinderling"],
      ["emberwing", "sparkmite"], ["magmaw", "slagback"], ["slagback", "emberwing", "cinderling"],
    ],
    [
      ["cinderling", "sparkmite"], ["emberwing"], ["slagback", "cinderling"], ["magmaw", "emberwing"], ["emberwing", "cinderling"], ["slagback", "magmaw"],
      ["slagback", "sparkmite"], ["emberwing", "cinderling"], ["slagback", "magmaw", "emberwing"],
    ],
  ]),
  cast(HEALTH[2], [
    [
      ["cinderling", "sparkmite"], ["ashweaver", "cinderling"], ["ashweaver", "slagback"], ["emberwing", "magmaw"], ["ashweaver", "slagback"],
      ["ashweaver", "emberwing", "cinderling"], ["magmaw", "cinderling"], ["emberwing", "slagback"], ["ashweaver", "slagback", "magmaw", "cinderling"],
    ],
    [
      ["cinderling"], ["ashweaver", "sparkmite"], ["ashweaver", "magmaw"], ["slagback", "emberwing"], ["ashweaver", "cinderling"], ["magmaw", "emberwing"],
      ["slagback", "cinderling"], ["ashweaver", "slagback", "magmaw"], ["ashweaver", "slagback", "emberwing", "cinderling"],
    ],
    [
      ["emberwing"], ["ashweaver", "emberwing"], ["ashweaver", "slagback", "sparkmite"], ["magmaw", "cinderling"], ["ashweaver", "emberwing"],
      ["ashweaver", "slagback", "magmaw"], ["emberwing", "sparkmite"], ["slagback", "magmaw"], ["ashweaver", "slagback", "emberwing"],
    ],
  ]),
  cast(HEALTH[3], [
    [["cinderling"], ["ashweaver", "slagback"], ["emberwing"], ["slagback", "magmaw"], ["ashweaver", "magmaw", "cinderling"], ["emberwing", "slagback"], ["ashweaver", "magmaw", "sparkmite"]],
    [["sparkmite"], ["ashweaver", "magmaw"], ["cinderling"], ["slagback", "emberwing"], ["ashweaver", "magmaw", "cinderling"], ["slagback", "cinderling"], ["emberwing", "magmaw"]],
    [["emberwing"], ["ashweaver", "slagback"], ["cinderling"], ["ashweaver", "slagback", "cinderling"], ["emberwing", "magmaw"], ["ashweaver", "slagback", "magmaw"], ["emberwing", "cinderling"]],
  ], [
    [g("tyrant", 1, 1), g("cinderling", 20, 1.4, 6), g("emberwing", 14, 2.2, 14)],
    [g("tyrant", 1, 1), g("sparkmite", 66, 0.45, 6), g("magmaw", 5, 5.6, 14)],
    [g("tyrant", 1, 1), g("cinderling", 12, 2.2, 6), g("slagback", 2, 12, 10), g("emberwing", 11, 2.8, 16)],
  ]),
];

export const EMBER: Race = {
  id: "ember",
  name: "Ember Rifts",
  boss: "tyrant",
  text: "Aliens stun towers, block hits and shield each other.",
  news: ["Towers on <b>heat vents</b> fire faster."],
  specials: { flying: ["emberwing"], armored: ["slagback"], fast: ["cinderling", "sparkmite"] },
  match: [[0.76, 1.14, 1.33, 0.66], undefined, [0.95, 1.1, 0.72, 0.79]],
  stages: [GATE, SLAG, SPAN, CRUCIBLE].map((map, i) => ({ map, waves: CASTS[i][0], others: CASTS[i].slice(1) })),
};
