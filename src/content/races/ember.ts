import { parseMap } from "../maps";
import { type Race, g, mix } from "../race";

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

export const EMBER: Race = {
  id: "ember",
  name: "Ember Rifts",
  boss: "tyrant",
  news: ["Towers on <b>heat vents</b> fire faster."],
  specials: { flying: ["emberwing", "drifter"], armored: ["bulwark"], fast: ["cinderling", "mite"], burrowers: ["burrower"] },
  stages: [
    {
      map: GATE,
      waves: [
        [g("cinderling", 14, 0.8)],
        [g("skitter", 26, 0.45), g("cinderling", 8, 1, 4)],
        [g("slagback", 3, 4), g("mite", 30, 0.25, 4)],
        [g("drifter", 16, 0.7), g("gnawer", 6, 1.8, 3)],
        [g("slagback", 5, 2.8), g("cinderling", 14, 0.7, 3)],
        [g("broodsac", 9, 1.3), g("bulwark", 5, 2.4, 3)],
        [g("drifter", 20, 0.55), g("cinderling", 20, 0.5, 4)],
        [g("slagback", 8, 2), g("skitter", 30, 0.35, 4), g("mender", 3, 3, 5)],
      ],
      others: [
        [
          mix({ skitter: 16 }),
          mix({ cinderling: 14, mite: 56 }),
          mix({ burrower: 8, cinderling: 8 }),
          mix({ broodsac: 7, skitter: 11 }),
          mix({ slagback: 4, drifter: 16 }),
          mix({ gnawer: 12, burrower: 14 }),
          mix({ cinderling: 30, mite: 54 }),
          mix({ slagback: 5, broodsac: 10, cinderling: 10 }),
        ],
        [
          mix({ drifter: 11 }),
          mix({ skitter: 18, drifter: 11 }),
          mix({ cinderling: 12, gnawer: 5 }),
          mix({ skitter: 14, slagback: 2, broodsac: 3 }),
          mix({ drifter: 26, cinderling: 12 }),
          mix({ slagback: 3, broodsac: 8, cinderling: 20 }),
          mix({ gnawer: 8, drifter: 16 }),
          mix({ bulwark: 5, drifter: 28, cinderling: 12 }),
        ],
      ],
    },
    {
      map: SLAG,
      waves: [
        [g("cinderling", 18, 0.65)],
        [g("emberwing", 10, 1)],
        [g("slagback", 6, 2.4), g("mite", 34, 0.22, 3)],
        [g("emberwing", 14, 0.8), g("gnawer", 8, 1.5, 4)],
        [g("burrower", 12, 1.1), g("cinderling", 16, 0.6, 4)],
        [g("bulwark", 8, 2), g("emberwing", 12, 0.8, 5)],
        [g("slagback", 9, 1.8), g("mender", 4, 2.5, 4)],
        [g("broodsac", 12, 1), g("emberwing", 18, 0.6, 4)],
        [g("slagback", 8, 1.8), g("cinderling", 26, 0.4, 4), g("emberwing", 14, 0.7, 8)],
      ],
      others: [
        [
          mix({ skitter: 12, mite: 26 }),
          mix({ emberwing: 10 }),
          mix({ broodsac: 8, cinderling: 14 }),
          mix({ burrower: 12, emberwing: 12 }),
          mix({ gnawer: 9, cinderling: 17 }),
          mix({ slagback: 8, cinderling: 27 }),
          mix({ broodsac: 11, emberwing: 10 }),
          mix({ gnawer: 10, burrower: 22 }),
          mix({ slagback: 5, broodsac: 12, emberwing: 11 }),
        ],
        [
          mix({ skitter: 20 }),
          mix({ emberwing: 10 }),
          mix({ bulwark: 5, cinderling: 13 }),
          mix({ slagback: 5, emberwing: 10 }),
          mix({ emberwing: 16, skitter: 18 }),
          mix({ slagback: 8, gnawer: 8 }),
          mix({ bulwark: 8, mender: 4 }),
          mix({ emberwing: 28, cinderling: 32 }),
          mix({ bulwark: 7, slagback: 5, emberwing: 12 }),
        ],
      ],
    },
    {
      map: SPAN,
      waves: [
        [g("skitter", 34, 0.35)],
        [g("ashweaver", 2, 5, 1), g("cinderling", 18, 0.6)],
        [g("ashweaver", 3, 4, 2), g("bulwark", 7, 2)],
        [g("emberwing", 22, 0.55), g("burrower", 8, 1.5, 4)],
        [g("slagback", 9, 1.8), g("ashweaver", 3, 4, 3)],
        [g("broodsac", 12, 1), g("ashweaver", 3, 4, 2), g("drifter", 14, 0.8, 5)],
        [g("gnawer", 14, 1), g("cinderling", 26, 0.4, 4)],
        [g("emberwing", 28, 0.45), g("slagback", 7, 2, 4)],
        [g("bulwark", 10, 1.6), g("ashweaver", 5, 2.6, 2), g("mender", 4, 3, 4), g("cinderling", 20, 0.5, 8)],
      ],
      others: [
        [
          mix({ cinderling: 30 }),
          mix({ ashweaver: 2, skitter: 20 }),
          mix({ ashweaver: 3, broodsac: 11 }),
          mix({ slagback: 6, emberwing: 12 }),
          mix({ ashweaver: 4, burrower: 22 }),
          mix({ gnawer: 11, emberwing: 24 }),
          mix({ broodsac: 13, cinderling: 15 }),
          mix({ slagback: 7, burrower: 22 }),
          mix({ ashweaver: 6, broodsac: 14, emberwing: 19 }),
        ],
        [
          mix({ emberwing: 16 }),
          mix({ ashweaver: 2, drifter: 14 }),
          mix({ skitter: 30, slagback: 3, ashweaver: 4 }),
          mix({ bulwark: 6, cinderling: 18 }),
          mix({ ashweaver: 3, emberwing: 30 }),
          mix({ bulwark: 8, ashweaver: 4, mender: 5 }),
          mix({ emberwing: 22, skitter: 34 }),
          mix({ slagback: 10, gnawer: 10 }),
          mix({ bulwark: 8, ashweaver: 5, emberwing: 22 }),
        ],
      ],
    },
    {
      map: CRUCIBLE,
      waves: [
        [g("cinderling", 28, 0.4)],
        [g("slagback", 8, 1.8), g("ashweaver", 2, 5, 3)],
        [g("emberwing", 26, 0.5)],
        [g("bulwark", 9, 1.8), g("burrower", 10, 1.3, 4)],
        [g("ashweaver", 4, 3, 1), g("broodsac", 12, 1), g("cinderling", 18, 0.6, 6)],
        [g("emberwing", 24, 0.5), g("slagback", 9, 1.7, 3)],
        [g("gnawer", 14, 1), g("ashweaver", 4, 3, 2), g("mite", 50, 0.18, 6)],
        [g("tyrant", 1, 1), g("cinderling", 20, 1.4, 6), g("emberwing", 14, 2.2, 14)],
      ],
      others: [
        [
          mix({ skitter: 32 }),
          mix({ ashweaver: 2, broodsac: 12 }),
          mix({ burrower: 20 }),
          mix({ slagback: 6, emberwing: 26 }),
          mix({ gnawer: 14, ashweaver: 4, cinderling: 24 }),
          mix({ bulwark: 6, burrower: 24 }),
          mix({ broodsac: 13, emberwing: 9 }),
          [g("tyrant", 1, 1), g("mite", 70, 0.45, 6), g("burrower", 10, 2.8, 14)],
        ],
        [
          mix({ emberwing: 15 }),
          mix({ bulwark: 7, ashweaver: 3 }),
          mix({ cinderling: 48 }),
          mix({ cinderling: 38, slagback: 6, ashweaver: 3 }),
          mix({ bulwark: 4, emberwing: 30 }),
          mix({ slagback: 11, ashweaver: 4, gnawer: 6 }),
          mix({ emberwing: 26, cinderling: 23 }),
          [g("tyrant", 1, 1), g("cinderling", 12, 2.2, 6), g("slagback", 2, 12, 10), g("emberwing", 11, 2.8, 16)],
        ],
      ],
    },
  ],
};
