import type { Biome, CellKind, GameMap, Point } from "../sim/types";

const LEGEND: Record<string, CellKind> = {
  ".": "build",
  "^": "raised",
  v: "vent",
  n: "nerve",
  "#": "rock",
  "=": "path",
  N: "path",
  C: "path",
  o: "deposit",
};

/** Reads a map sketch. The path is derived from it and must be one line without gaps, branches or touching bends. */
export function parseMap(id: string, name: string, sketch: string, biome?: Biome): GameMap {
  const rows = sketch.trim().split("\n").map((r) => r.trim());
  const height = rows.length;
  const width = rows[0].length;
  const fail = (text: string): never => {
    throw new Error(`Map ${id}: ${text}`);
  };
  const cells: CellKind[] = [];
  const deposits: GameMap["deposits"] = [];
  let nest: Point | undefined;
  let core: Point | undefined;
  rows.forEach((row, y) => {
    if (row.length !== width) fail(`row ${y} has ${row.length} cells, expected ${width}`);
    [...row].forEach((c, x) => {
      cells.push(LEGEND[c] ?? fail(`unknown "${c}" at ${x},${y}`));
      if (c === "N") nest = nest ? fail("two nests") : { x, y };
      if (c === "C") core = core ? fail("two cores") : { x, y };
      if (c === "o") deposits.push({ x, y });
    });
  });
  if (!nest || !core) return fail("needs one nest N and one core C");
  const isPath = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && cells[y * width + x] === "path";
  const path: Point[] = [nest];
  let from: Point | undefined;
  let at = nest;
  while (at.x !== core.x || at.y !== core.y) {
    const next = [[1, 0], [0, 1], [-1, 0], [0, -1]]
      .map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy }))
      .filter((p) => isPath(p.x, p.y) && !(from && p.x === from.x && p.y === from.y));
    if (next.length !== 1) fail(`${next.length ? "branch" : "dead end"} at ${at.x},${at.y}`);
    from = at;
    at = next[0];
    path.push(at);
    if (path.length > cells.length) fail("the path loops");
  }
  const loose = cells.filter((c) => c === "path").length - path.length;
  if (loose) fail(`${loose} path cells are not connected`);
  return { id, name, ...(biome && { biome }), width, height, cells, path, deposits };
}

export const LANDFALL = parseMap(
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

export const REACH = parseMap(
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

export const YARD = parseMap(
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

export const CRADLE = parseMap(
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

export const GATE = parseMap(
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

export const SLAG = parseMap(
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

export const SPAN = parseMap(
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

export const CRUCIBLE = parseMap(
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

export const GULLET = parseMap(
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

export const MARROW = parseMap(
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

export const OSSUARY = parseMap(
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

export const CORTEX = parseMap(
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
