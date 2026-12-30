import { parseMap } from "../maps";
import { HEALTH, type Race, cast, g } from "../race";

const CARAVAN = parseMap(
  "caravan-gate",
  "Caravan Gate",
  `
  ###........#....####
  ......o.............
  #o.^.======.........
  .....=^..r=...=====N
  .....=....=o..=.....
  ..C..=.o..=...=^....
  ..=r.=....=...=.....
  ..=..=....=...=.....
  ..=..=....=..^=r...o
  #r=..=....=====.....
  ..====.^.o......o...
  #o...r.......o......
  ###...#..#..#..#####
  `,
  "dune",
);

const TEMPLE = parseMap(
  "buried-temple",
  "Buried Temple",
  `
  ###.....o....#..####
  ..o..............o.#
  #....o.^....o.......
  ..========....^.....
  .r=......=o..=====..
  #.=......=...=.o.=r#
  ..=...r..=..^=...=..
  ..=====..=...=...=..
  #r....=..=..o=...=..
  ....r.=..=====.^.=.#
  N======..........=..
  .........^......rC.#
  ####o..#...##....###
  `,
  "dune",
);

const FLATS = parseMap(
  "glass-flats",
  "Glass Flats",
  `
  ####..#...#..#...###
  .^.......o....r..r..
  #.=====.....======..
  ..=...=.....=...^=o.
  ..=...=..^.o=.o..=..
  ..=.^.=.....=....=..
  ..=...=======....=..
  #.=....o.r....^.r=..
  ..=........o.....=..
  o.========...r...=..
  #.o......=...C====..
  .........=r.........
  ###...o..N.##....###
  `,
  "dune",
);

const PIT = parseMap(
  "worm-pit",
  "Worm Pit",
  `
  ###..............###
  N=================..
  ....o...r...o.^..=.o
  .................=..
  .^.=====........r=..
  ...=...=...=======..
  ...=...=..r=.^.....o
  #o.=...=...=.....o..
  ...=...=...======..o
  o..=..^=r.....^.=r.#
  ...C...=..^.r...=...
  #......==========..#
  ###o#.....o......###
  `,
  "dune",
);

/** Who comes in each wave: the usual list of every stage, then the others. */
const CASTS = [
  cast(HEALTH[0], [
    [["sandling"], ["sandling", "scarab"], ["skimmer"], ["delver", "sandling"], ["skimmer", "scarab"], ["delver"], ["sandling", "skimmer"], ["delver", "scarab", "skimmer"]],
    [["skimmer"], ["sandling"], ["scarab", "sandling"], ["skimmer"], ["delver", "scarab"], ["sandling", "skimmer"], ["scarab", "delver"], ["skimmer", "delver", "sandling"]],
    [["scarab"], ["skimmer", "sandling"], ["delver"], ["scarab", "skimmer"], ["sandling", "delver"], ["skimmer"], ["delver", "scarab"], ["scarab", "skimmer", "sandling"]],
  ]),
  cast(HEALTH[1], [
    [["sandling"], ["locust"], ["scarab", "skimmer"], ["locust", "delver"], ["skimmer"], ["locust", "scarab"], ["delver", "sandling"], ["locust", "skimmer"], ["delver", "scarab", "locust"]],
    [
      ["skimmer"], ["sandling", "locust"], ["delver"], ["scarab", "sandling"], ["locust", "skimmer"], ["delver", "scarab"], ["locust", "sandling"],
      ["skimmer", "scarab"], ["locust", "delver", "skimmer"],
    ],
    [["scarab"], ["skimmer"], ["locust", "sandling"], ["delver", "skimmer"], ["scarab", "locust"], ["sandling", "skimmer"], ["delver", "locust"], ["scarab"], ["locust", "scarab", "skimmer"]],
  ]),
  cast(HEALTH[2], [
    [
      ["locust"], ["dustcaller", "sandling"], ["scarab", "skimmer"], ["dustcaller", "delver"], ["locust", "skimmer"], ["dustcaller", "scarab"],
      ["delver", "locust"], ["dustcaller", "sandling", "skimmer"], ["dustcaller", "delver", "scarab", "locust"],
    ],
    [
      ["sandling"], ["dustcaller", "scarab"], ["locust", "delver"], ["skimmer"], ["dustcaller", "locust"], ["scarab", "delver"], ["dustcaller", "skimmer"],
      ["sandling", "locust"], ["dustcaller", "delver", "scarab", "skimmer"],
    ],
    [
      ["skimmer"], ["dustcaller", "locust"], ["sandling", "scarab"], ["dustcaller", "delver"], ["scarab", "locust"], ["dustcaller", "sandling", "skimmer"],
      ["delver"], ["dustcaller", "scarab"], ["dustcaller", "locust", "delver", "skimmer"],
    ],
  ]),
  cast(HEALTH[3], [
    [["scarab", "sandling"], ["dustcaller", "locust"], ["skimmer"], ["delver", "scarab"], ["dustcaller", "locust", "sandling"], ["skimmer", "scarab"], ["dustcaller", "delver", "locust"]],
    [["locust"], ["dustcaller", "sandling"], ["delver", "skimmer"], ["scarab", "locust"], ["dustcaller", "scarab"], ["locust", "delver"], ["dustcaller", "skimmer", "sandling"]],
    [["skimmer"], ["dustcaller", "scarab"], ["locust", "sandling"], ["delver", "skimmer"], ["dustcaller", "locust"], ["scarab", "delver"], ["dustcaller", "locust", "skimmer"]],
  ], [
    [g("sandworm", 1, 1), g("sandling", 24, 1.5, 6), g("scarab", 5, 6, 12)],
    [g("sandworm", 1, 1), g("locust", 9, 3.2, 6), g("skimmer", 10, 3, 12)],
    [g("sandworm", 1, 1), g("delver", 3, 8, 6), g("sandling", 30, 1.1, 12)],
  ]),
];

export const DUNE: Race = {
  id: "dune",
  name: "The Sunken Dunes",
  boss: "sandworm",
  text: "Aliens limit damage per hit, reduce range and switch between ground and air.",
  news: ["Kills of towers in <b>ruins</b> give more ore."],
  specials: { flying: ["skimmer"], armored: ["delver"], fast: ["sandling", "skimmer"], burrowers: ["delver"] },
  match: [[0.66, 1.16, 1.21, 1.16], [0.6, 0.85, 0.63, 1.36], [0.64, 1.16, 0.74, 1.14]],
  stages: [CARAVAN, TEMPLE, FLATS, PIT].map((map, i) => ({ map, waves: CASTS[i][0], others: CASTS[i].slice(1) })),
};
