import { parseMap } from "../maps";
import { type Race, g, mix } from "../race";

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

export const HIVE: Race = {
  id: "hive",
  name: "The Hive",
  boss: "hivemind",
  news: ["Towers on <b>nerve cells</b> ignore all alien resistances."],
  specials: { flying: ["carrier", "emberwing"], armored: ["bulwark", "slagback"], fast: ["ravager", "skitter"], burrowers: ["burrower"] },
  stages: [
    {
      map: GULLET,
      waves: [
        mix({ skitter: 19 }),
        mix({ shade: 8, mite: 33 }),
        mix({ ravager: 6, skitter: 11 }),
        mix({ drifter: 19, shade: 9 }),
        mix({ ravager: 8, gnawer: 7 }),
        mix({ shade: 16, bulwark: 5 }),
        mix({ emberwing: 23, ravager: 9 }),
        mix({ ravager: 10, shade: 16, broodsac: 6 }),
      ],
      others: [
        [
          mix({ mite: 57 }),
          mix({ ravager: 4, skitter: 11 }),
          mix({ shade: 13, mite: 33 }),
          mix({ broodsac: 6, ravager: 4 }),
          mix({ emberwing: 20, shade: 9 }),
          mix({ ravager: 11, mender: 9 }),
          mix({ burrower: 16, shade: 21 }),
          mix({ bulwark: 6, ravager: 8, emberwing: 10 }),
        ],
        [
          mix({ drifter: 13 }),
          mix({ skitter: 18, shade: 4 }),
          mix({ gnawer: 5, drifter: 12 }),
          mix({ ravager: 6, gnawer: 5 }),
          mix({ broodsac: 7, emberwing: 13 }),
          mix({ shade: 18, burrower: 13 }),
          mix({ ravager: 14, mite: 64 }),
          mix({ shade: 18, emberwing: 18, bulwark: 4 }),
        ],
      ],
    },
    {
      map: MARROW,
      waves: [
        mix({ ravager: 5 }),
        mix({ carrier: 3, skitter: 8 }),
        mix({ shade: 13, gnawer: 5 }),
        mix({ carrier: 4, ravager: 5 }),
        mix({ slagback: 6, shade: 13 }),
        mix({ broodsac: 8, emberwing: 19 }),
        mix({ ravager: 13, mender: 6, shade: 9 }),
        mix({ carrier: 9, bulwark: 4 }),
        mix({ ravager: 10, carrier: 5, shade: 18 }),
      ],
      others: [
        [
          mix({ shade: 12 }),
          mix({ carrier: 3, mite: 25 }),
          mix({ ravager: 6, skitter: 15 }),
          mix({ emberwing: 16, shade: 11 }),
          mix({ carrier: 4, burrower: 11 }),
          mix({ bulwark: 6, ravager: 7 }),
          mix({ shade: 23, carrier: 5 }),
          mix({ ravager: 13, slagback: 7 }),
          mix({ carrier: 7, broodsac: 8, ravager: 5 }),
        ],
        [
          mix({ skitter: 12, mite: 36 }),
          mix({ carrier: 3, shade: 4 }),
          mix({ emberwing: 12, ravager: 4 }),
          mix({ gnawer: 8, shade: 12 }),
          mix({ carrier: 5, skitter: 27 }),
          mix({ shade: 19, slagback: 6 }),
          mix({ ravager: 12, emberwing: 18 }),
          mix({ broodsac: 12, shade: 23 }),
          mix({ carrier: 6, bulwark: 5, ravager: 8 }),
        ],
      ],
    },
    {
      map: OSSUARY,
      waves: [
        mix({ shade: 13 }),
        mix({ binder: 2, ravager: 6 }),
        mix({ binder: 2, bulwark: 5 }),
        mix({ carrier: 4, shade: 12 }),
        mix({ binder: 4, slagback: 5, skitter: 22 }),
        mix({ emberwing: 23, ravager: 9 }),
        mix({ binder: 4, broodsac: 9, shade: 18 }),
        mix({ carrier: 8, ravager: 10 }),
        mix({ binder: 5, ravager: 10, bulwark: 4, carrier: 4 }),
      ],
      others: [
        [
          mix({ ravager: 6 }),
          mix({ binder: 2, skitter: 28 }),
          mix({ carrier: 4, mite: 51 }),
          mix({ binder: 3, gnawer: 8, shade: 10 }),
          mix({ emberwing: 18, shade: 18 }),
          mix({ binder: 4, ravager: 16 }),
          mix({ carrier: 6, slagback: 6 }),
          mix({ binder: 5, shade: 25, burrower: 17 }),
          mix({ binder: 5, carrier: 6, broodsac: 7, ravager: 8 }),
        ],
        [
          mix({ emberwing: 12 }),
          mix({ binder: 2, shade: 14 }),
          mix({ ravager: 6, broodsac: 4 }),
          mix({ binder: 3, carrier: 3, ravager: 5 }),
          mix({ bulwark: 6, shade: 15 }),
          mix({ binder: 4, burrower: 13, emberwing: 16 }),
          mix({ ravager: 13, mender: 4, carrier: 4 }),
          mix({ binder: 4, slagback: 7, shade: 23 }),
          mix({ binder: 5, shade: 20, ravager: 9, emberwing: 17 }),
        ],
      ],
    },
    {
      map: CORTEX,
      waves: [
        mix({ ravager: 4, skitter: 13 }),
        mix({ binder: 2, shade: 19 }),
        mix({ carrier: 5, emberwing: 10 }),
        mix({ binder: 3, bulwark: 4, ravager: 6 }),
        mix({ shade: 22, broodsac: 10 }),
        mix({ carrier: 7, ravager: 10 }),
        mix({ binder: 5, slagback: 7, shade: 24 }),
        [g("hivemind", 1, 1), g("ravager", 5, 5, 6), g("shade", 10, 2.4, 12)],
      ],
      others: [
        [
          mix({ shade: 12, mite: 30 }),
          mix({ ravager: 7, emberwing: 7 }),
          mix({ binder: 3, burrower: 9, gnawer: 7 }),
          mix({ carrier: 5, shade: 15 }),
          mix({ binder: 4, ravager: 17 }),
          mix({ emberwing: 25, slagback: 7 }),
          mix({ binder: 4, carrier: 6, shade: 24 }),
          [g("hivemind", 1, 1), g("carrier", 3, 8, 6), g("mite", 60, 0.5, 12)],
        ],
        [
          mix({ drifter: 23 }),
          mix({ binder: 2, gnawer: 5, shade: 9 }),
          mix({ ravager: 9, broodsac: 5 }),
          mix({ emberwing: 20, shade: 17 }),
          mix({ binder: 4, slagback: 5, ravager: 8 }),
          mix({ carrier: 7, burrower: 17 }),
          mix({ binder: 4, shade: 24, bulwark: 7 }),
          [g("hivemind", 1, 1), g("emberwing", 10, 2.6, 6), g("ravager", 5, 5, 12)],
        ],
      ],
    },
  ],
};
