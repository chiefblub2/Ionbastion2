import { parseMap } from "../maps";
import { type Race, g, mix } from "../race";

const LANDFALL = parseMap(
  "landfall",
  "Landfall",
  `
  ##...o....##....^.##
  N=====....#.........
  .....=..^......o..#.
  .#.^.=...=====....##
  .o...=...=...=...^..
  ..====.o.=.^.=...C..
  ..=..#...=...=...=..
  o.=.^....=.o.=.^.=..
  ..=...^..=...=...=.o
  ..========.#.=...=..
  #............=====..
  ##..o...^.....^....#
  ###.....##..o.....##
  `,
);

const REACH = parseMap(
  "hollow-reach",
  "Hollow Reach",
  `
  ##.....#..#..#o...##
  #................^.#
  #....^......=====..#
  #...=====.^.=...=...
  ....=.o.=...=...=...
  #...=...=#..=...=..#
  #...=..^=..o=..#=...
  #.^#=...=...=...=...
  #...=...=====...=..o
  ....=.....^.....==C.
  N====.....#.........
  o.......o..........#
  #o.##.#...........##
  `,
);

const YARD = parseMap(
  "sunken-yard",
  "Sunken Yard",
  `
  ####.....^.##...#.##
  #.^......#.........#
  ...=============..o#
  ...=.........^.=...#
  #..=...........=....
  ...=..==========....
  N===.#=.............
  .oo#..=o#o...o...#.#
  ^.....=.............
  ......===========C..
  #.....^...^.........
  #..................#
  ##...##....o...#.###
  `,
);

const CRADLE = parseMap(
  "cradle",
  "The Cradle",
  `
  #.N.#..^.#o#..##..##
  #.=o............o..#
  ..=...=====..#....#.
  ..=...=...=....#...#
  ..=...=o..=...====C.
  ..=..^=..^=#..=.....
  ^.=.#.=...=o.^=.....
  ..=...=...=...=.^..#
  ..=...=...=...=....#
  #.=====...=...=.....
  o.........=====.....
  #............^o....#
  o#.##.#.#....#.#.###
  `,
);

export const COLONY: Race = {
  id: "colony",
  name: "The Colony",
  boss: "matriarch",
  text: "Swarms and armored aliens. Some heal others, some burrow.",
  news: [],
  specials: { flying: ["drifter"], armored: ["bulwark"], fast: ["skitter", "mite"], burrowers: ["burrower"] },
  match: [undefined, [1.01, 0.61, 0.67, 1.34], [1.21, 0.8, 0.64, 1.04]],
  stages: [
    {
      map: LANDFALL,
      waves: [
        [g("skitter", 8, 1.1)],
        [g("skitter", 14, 0.8)],
        [g("skitter", 10, 0.8), g("gnawer", 2, 3, 4)],
        [g("mite", 24, 0.3), g("gnawer", 2, 4, 6)],
        [g("drifter", 6, 1.4), g("skitter", 12, 0.6, 5)],
        [g("skitter", 24, 0.4), g("gnawer", 5, 2.5, 4)],
        [g("mite", 40, 0.2), g("drifter", 8, 1, 5)],
        [g("gnawer", 10, 1.5), g("skitter", 26, 0.4, 5)],
      ],
      others: [
        [
          mix({ skitter: 8 }),
          mix({ skitter: 6, mite: 22 }),
          mix({ skitter: 8, mite: 28 }),
          mix({ gnawer: 4 }),
          mix({ drifter: 8, mite: 28 }),
          mix({ mite: 60, gnawer: 6 }),
          mix({ drifter: 10, skitter: 11 }),
          mix({ gnawer: 8, mite: 50, skitter: 16 }),
        ],
        [
          mix({ skitter: 8 }),
          mix({ skitter: 7, drifter: 5 }),
          mix({ drifter: 8, skitter: 5 }),
          mix({ gnawer: 4 }),
          mix({ drifter: 14 }),
          mix({ gnawer: 6, drifter: 14 }),
          mix({ mite: 30, drifter: 10 }),
          mix({ gnawer: 8, drifter: 18, mite: 20 }),
        ],
      ],
    },
    {
      map: REACH,
      waves: [
        [g("skitter", 14, 0.8)],
        [g("broodsac", 4, 2.4), g("skitter", 8, 0.8, 4)],
        [g("bulwark", 2, 5), g("mite", 20, 0.3, 4)],
        [g("drifter", 12, 0.9)],
        [g("broodsac", 7, 1.6), g("gnawer", 4, 2, 5)],
        [g("bulwark", 4, 3.5), g("skitter", 20, 0.5, 3)],
        [g("drifter", 14, 0.7), g("broodsac", 5, 2, 4)],
        [g("bulwark", 6, 2.6), g("mite", 40, 0.2, 5)],
        [g("bulwark", 5, 2.5), g("gnawer", 8, 1.4, 3), g("drifter", 14, 0.7, 6)],
      ],
      others: [
        [
          mix({ drifter: 9 }),
          mix({ skitter: 13, drifter: 9 }),
          mix({ gnawer: 4, mite: 24 }),
          mix({ skitter: 18 }),
          mix({ bulwark: 2, drifter: 22 }),
          mix({ broodsac: 8, drifter: 9 }),
          mix({ bulwark: 3, skitter: 21 }),
          mix({ broodsac: 9, drifter: 12 }),
          mix({ bulwark: 3, broodsac: 7, drifter: 22 }),
        ],
        [
          mix({ skitter: 14 }),
          mix({ bulwark: 2, skitter: 11 }),
          mix({ gnawer: 4, drifter: 5 }),
          mix({ mite: 54 }),
          mix({ skitter: 18, bulwark: 2, gnawer: 3 }),
          mix({ gnawer: 9, drifter: 13 }),
          mix({ bulwark: 4, mite: 40 }),
          mix({ gnawer: 10, broodsac: 5 }),
          mix({ bulwark: 5, drifter: 16, broodsac: 5 }),
        ],
      ],
    },
    {
      map: YARD,
      waves: [
        [g("skitter", 18, 0.6)],
        [g("burrower", 6, 1.8)],
        [g("mender", 2, 4, 2), g("gnawer", 5, 1.8)],
        [g("drifter", 16, 0.7), g("burrower", 4, 2, 4)],
        [g("bulwark", 5, 2.6), g("mender", 3, 3, 3)],
        [g("burrower", 12, 1.1), g("mite", 30, 0.25, 4)],
        [g("broodsac", 9, 1.3), g("mender", 3, 3, 3)],
        [g("drifter", 24, 0.5), g("gnawer", 8, 1.5, 3)],
        [g("bulwark", 8, 2), g("mender", 4, 2.5, 3), g("burrower", 8, 1.5, 6)],
      ],
      others: [
        [
          mix({ mite: 54 }),
          mix({ burrower: 6 }),
          mix({ broodsac: 4, mender: 2 }),
          mix({ burrower: 8, skitter: 13 }),
          mix({ gnawer: 8, burrower: 6 }),
          mix({ broodsac: 7, mender: 4 }),
          mix({ burrower: 14, drifter: 8 }),
          mix({ bulwark: 4, burrower: 12 }),
          mix({ burrower: 16, broodsac: 8, mender: 5 }),
        ],
        [
          mix({ drifter: 12 }),
          mix({ bulwark: 2 }),
          mix({ drifter: 9, mender: 4 }),
          mix({ burrower: 5, skitter: 20 }),
          mix({ gnawer: 4, drifter: 22 }),
          mix({ bulwark: 4, mender: 5 }),
          mix({ burrower: 7, drifter: 20 }),
          mix({ bulwark: 3, gnawer: 10, mender: 2 }),
          mix({ bulwark: 6, drifter: 28, mender: 2 }),
        ],
      ],
    },
    {
      map: CRADLE,
      waves: [
        [g("skitter", 24, 0.5)],
        [g("gnawer", 8, 1.5), g("mender", 2, 4, 3)],
        [g("drifter", 20, 0.6)],
        [g("bulwark", 6, 2.4), g("burrower", 6, 1.8, 3)],
        [g("broodsac", 10, 1.2), g("mender", 3, 3, 4)],
        [g("drifter", 18, 0.6), g("bulwark", 6, 2.2, 4)],
        [g("burrower", 14, 0.9), g("mite", 40, 0.2, 4)],
        [g("matriarch", 1, 1), g("skitter", 16, 1.5, 6), g("drifter", 10, 2.5, 14)],
      ],
      others: [
        [
          mix({ mite: 72 }),
          mix({ broodsac: 5, skitter: 9 }),
          mix({ burrower: 11 }),
          mix({ gnawer: 9, drifter: 22 }),
          mix({ bulwark: 6, mender: 3 }),
          mix({ broodsac: 10, burrower: 10 }),
          mix({ drifter: 20, skitter: 22 }),
          [g("matriarch", 1, 1), g("mite", 40, 0.6, 6), g("burrower", 6, 4, 14)],
        ],
        [
          mix({ drifter: 16 }),
          mix({ bulwark: 3, mender: 4 }),
          mix({ gnawer: 8 }),
          mix({ broodsac: 6, skitter: 34 }),
          mix({ burrower: 7, drifter: 24 }),
          mix({ bulwark: 4, gnawer: 12 }),
          mix({ broodsac: 8, drifter: 9 }),
          [g("matriarch", 1, 1), g("gnawer", 4, 5, 6), g("drifter", 11, 2.3, 14)],
        ],
      ],
    },
  ],
};
