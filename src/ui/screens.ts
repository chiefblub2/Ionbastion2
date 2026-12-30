import { RACES } from "../content/races";
import { ACTS } from "../content/act";
import { version } from "../../package.json";
import { RUN } from "../content/act";
import { ALIENS } from "../content/aliens";
import { MAX_DIFFICULTY, difficultyName, ruleText, rulesTo } from "../content/difficulty";
import { GENOMES, GENOME_KINDS } from "../content/genomes";
import { MAX_MUTATION, MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { RELICS, modsOf } from "../content/relics";
import { BUILDERS, BUILDER_IDS } from "../content/builders";
import { TOWERS } from "../content/towers";
import { type Run, type Stop, actOf, canGather, canRenew, canRepair, forecast, inWorkshop, newsOf, racesFor, owns, repairOf, supplyOf } from "../run/run";
import { MISSION_COUNT, type Result, type RunRecord, isOver, openTo, resultOf } from "../run/record";
import type { Saving } from "../run/results";
import { raceOf, wavesOf } from "../run/waves";
import { type Genes, genesOf } from "../sim/mutation";
import type { AlienKind, BuilderId, GameMap, Genome, MutationKind, PartId, RaceId, RelicKind, Swarm, TowerKind } from "../sim/types";
import { UNSAVED, alienTraits, mutationName, mutationParts, mutationText, roman, specialText } from "./facts";
import { type Hint, type Topic, campGuideOf, mapGuideOf, shopGuideOf, twinGuideOf } from "./guide";
import { Tour } from "./tour";
import { byKeys } from "./keys";
import { type Action, GROUPS, type Keymap, actionText } from "./keymap";
import { matchHtml, towersHtml } from "./swarm";
import { genomeChip, genomeSign } from "./genome";
import type { ScreenName } from "../telemetry/events";
import { type Bench, type Place, affordable, canSpend, exhibitOf, openBench, opensShop, untouched, workshopHtml } from "./workshop";

export interface ScreenActions {
  start: (difficulty: number, builder: BuilderId) => void;
  daily: (builder: BuilderId) => void;
  /** A builder is looked at before a run. */
  viewBuilder: (builder: BuilderId, daily: boolean) => void;
  race: (race: RaceId) => void;
  /** Puts a text on the clipboard; says whether it worked. */
  copy: (text: string) => Promise<boolean>;
  resume: () => void;
  choose: (lane: number) => void;
  relic: (relic: RelicKind) => void;
  /** The choice of relics is lost: get another one, or go on without. */
  renew: () => void;
  /** Tries again to save the results that wait for it. */
  retry: () => void;
  splice: (tower: TowerKind, genome: Genome) => void;
  buy: (tower: TowerKind, part: PartId) => void;
  /** Puts an owned part in or takes it out. */
  fit: (tower: TowerKind, part: PartId) => void;
  gather: (genome: Genome) => void;
  /** An option is being tried on. */
  preview: (tower: TowerKind, option: PartId | Genome, affordable: boolean) => void;
  /** Shows a tower in the workshop; without one the board comes back. */
  exhibit: (what?: ReturnType<typeof exhibitOf>) => void;
  /** Names the hint on the screen. */
  hinted: (id: string) => void;
  /** Something is explained and does not come again. */
  learn: (topic: Topic) => void;
  /** The player does not want to be told about it. */
  skip: (hint: Hint) => void;
  /** All hints come once more. */
  again: () => void;
  /** Turns it, in radians. */
  turn: (by: number) => void;
  repair: () => void;
  leave: () => void;
  title: () => void;
  /** Which key does what. */
  keymap: Keymap;
}
export type Screen = "title" | "run";
/** What the title leads to. */
type Page = "title" | "new" | "daily" | "history" | "keys";
/** What outlives a run. */
export interface Keep {
  record: RunRecord;
  saving?: Saving;
  /** Nothing can be stored here, so a reload loses the run. */
  unsaved: boolean;
  /** Today's date (UTC). */
  today: string;
  /** Chosen last. */
  difficulty: number;
  builder: BuilderId;
  /** What the hints have explained on this device. */
  knows: (topic: Topic) => boolean;
  /** Whether there is anything they could explain again. */
  hinted: boolean;
  /** Whether the player uses fingers. */
  touch: boolean;
}
type Icon = (kind: TowerKind, genes?: Genes) => string;
/** Pictures of the towers as this run has them. */
const own = (run: Run, icon: Icon) => (t: TowerKind) => icon(t, genesOf(run, t));

const genomes = (run: Run) => `${supplyOf(run)} genome${supplyOf(run) > 1 ? "s" : ""}`;

/** The path as a small drawing. */
function sketch(map: GameMap) {
  const line = map.path.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(" ");
  const dots = map.deposits.map((d) => `<circle class="ore" cx="${d.x + 0.5}" cy="${d.y + 0.5}" r=".36"/>`).join("");
  const nest = map.path[0];
  const core = map.path.at(-1)!;
  return `<svg class="sketch ${map.biome ?? "colony"}" viewBox="0 0 ${map.width} ${map.height}" aria-hidden="true"><polyline points="${line}"/>${dots}<circle class="nest" cx="${nest.x + 0.5}" cy="${nest.y + 0.5}" r=".75"/><circle class="core" cx="${core.x + 0.5}" cy="${core.y + 0.5}" r=".75"/></svg>`;
}

/** Mutations of a swarm; those new at a stop say where they come from. */
function swarmList(swarm: Swarm, { learned, wild }: ReturnType<typeof newsOf> = {}) {
  const from = (k: MutationKind) => [k === learned && `from your ${MUTATIONS[k].resists} damage`, k === wild && "map mutation"].filter(Boolean).join(", ");
  const kinds = MUTATION_KINDS.filter((k) => swarm[k]);
  if (!kinds.length) return `<p class="dim">None</p>`;
  return `<ul class="swarm">${kinds
    .map((k) => {
      const up = from(k);
      return `<li${up ? ' class="up"' : ""}><b>${mutationText(k, swarm[k]!)}</b><span>${mutationName(k, swarm[k]!)}${up ? ` · <em>${up}</em>` : ""}</span></li>`;
    })
    .join("")}</ul>`;
}

/** The head of every page of a run. `plain` leaves out what the player has, where the page itself tells what is new. What the towers have is told by the workshop. */
function status(run: Run, plain = false) {
  const count = run.relics.length;
  return `<div class="panel strip">
    <span class="core">Core <b>${run.core}/${run.maxCore}</b></span>
    ${plain ? "" : `<span class="genomes">${GENOME_KINDS.map((g) => genomeChip(g, run.genomes[g])).join("")}</span>`}
    ${tags(run)}
    ${count && !plain ? `<span class="relics"><i title="${run.relics.map((r) => `${RELICS[r].name}: ${RELICS[r].text}`).join("\n")}">${count} relic${count > 1 ? "s" : ""}</i></span>` : ""}
    <span class="ends-strip">${inWorkshop(run) ? `<button class="to-shop${canSpend(run) ? " new" : ""}" data-a="shop">Workshop</button>` : ""}<button data-a="title">Menu</button></span></div>`;
}

/** What makes a run different from a normal one. */
const tags = (run: Run) =>
  [
    run.difficulty && `<span class="tag" title="${rulesTo(run.difficulty).join(". ")}">${difficultyName(run.difficulty)}</span>`,
    run.daily && `<span class="tag" title="Same choice of races and missions for everyone on ${dateText(run.daily)}">Daily run</span>`,
  ].filter(Boolean).join("");

const dateText = (day: string) => new Date(day).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
function resultText(r: Result) {
  const at = r.difficulty ? ` at difficulty ${r.difficulty}` : "";
  return r.won ? `Victory${at} with ${r.core}/${r.maxCore} core HP` : `Defeat${at} after ${r.missions} of ${MISSION_COUNT} missions`;
}
/** Who played against whom. Results from before the choice belong to the Gunner. */
const sidesText = ({ builder = "gunner", races = [] }: Pick<Result, "builder" | "races">) => `${BUILDERS[builder].name}${races.length ? ` against ${races.map(raceName).join(", ")}` : ""}`;
export const shareText = (r: Result) => `Ion Bastion 2: Xeno, daily run ${r.day}\n${resultText(r)}\n${sidesText(r)}`;
const raceName = (r: RaceId) => r[0].toUpperCase() + r.slice(1);

/** "0.5.0-beta" reads "0.5 Beta". */
export const versionText = (v: string) => v.replace(/\.0(?=-|$)/, "").replace(/-(\w)/, (_, c: string) => ` ${c.toUpperCase()}`);

const bossOf = (run: Pick<Run, "act" | "races">, act = run.act) => ALIENS[RACES[run.races[act - 1]].boss].name;
/** What the card of the last stop says. */
export const bossText = (run: Pick<Run, "act" | "races">) => `Boss: ${bossOf(run)}. Win to ${run.act < ACTS.length ? `reach Act ${roman(run.act + 1)}` : "complete the run"}.`;
const stopName = (stop: Stop) => (stop.kind === "camp" ? "Camp" : stop.map.name);
const isBoss = (run: Run, stop: Stop) => stop.kind === "mission" && stop.stage === raceOf(run).stages.length - 1;

function track(run: Run) {
  return `<div class="way"><h1 class="act-name"><small>Act ${roman(run.act)}</small> ${raceOf(run).name}</h1><ol class="track">${actOf(run)
    .map((lanes, i) => {
      const state = i < run.column ? "done" : i === run.column ? "here" : "ahead";
      const lost = i < run.column;
      return `<li class="${state}">${lanes.map((s) => `<span class="${isBoss(run, s) ? "boss-stop" : s.kind === "mission" && s.elite ? "elite" : ""}">${isBoss(run, s) ? "Boss" : stopName(s)}</span>`).join(lost ? "" : "<small>or</small>")}</li>`;
    })
    .join("")}</ol></div>`;
}

/** What decides between two missions; the mutations in words and the aliens only when asked for (`details`). */
function stopCard(run: Run, stop: Stop, lane: number, icon: Icon, details: boolean) {
  if (stop.kind === "camp")
    return `<article class="panel stop"><h2>Camp</h2><p>${run.relics.includes("crew") ? `Repair the core (+${repairOf(run)} HP) and take ${genomes(run)}.` : `Choose one: repair the core (+${repairOf(run)} HP) or take ${genomes(run)}.`}</p><button class="go" data-choose="${lane}">Enter camp</button></article>`;
  const { waves, specials } = wavesOf(run, stop.stage, lane);
  const kinds = [...new Set(waves.flat().map((g) => g.alien))] as AlienKind[];
  const swarm = forecast(run, stop);
  const match = matchHtml({ builder: run.builder, swarm, hybrids: run.hybrids, mods: modsOf(run.relics) }, own(run, icon));
  const facts = isBoss(run, stop) ? [bossText(run)] : [`${waves.length} waves`, ...(stop.elite ? [`<em>Elite: +${Math.round((RUN.elite.toughness - 1) * 100)}% alien HP</em>`, "Double genomes"] : [])];
  return `<article class="panel stop${stop.elite ? " elite" : ""}">
    <header><div><h2>${stop.map.name}</h2><p class="facts">${facts.map((f) => `<span>${f}</span>`).join("")}${specials.map((s) => `<span class="special">${specialText(s)}</span>`).join("")}</p></div>${sketch(stop.map)}</header>
    ${match && `<section><h3>Damage of your towers</h3>${match}</section>`}
    <div class="stop-acts"><button class="go" data-choose="${lane}">Start mission</button><button class="go plain" data-a="details" data-lane="${lane}" aria-expanded="${details}">${details ? "Less" : "Details"}</button></div>
    ${details ? `<div class="stop-body"><section><h3>Alien mutations</h3>${swarmList(swarm, newsOf(run, stop))}</section>
    <section><h3>Aliens</h3><p class="aliens">${kinds.map((k) => `<span class="alien ${k}" title="${alienTraits(ALIENS[k]).join(", ") || "no special abilities"}">${ALIENS[k].name}</span>`).join("")}</p></section></div>` : ""}</article>`;
}

/** Pictures of the landscapes, made by `scripts/land.ts`. */
const VIEWS = import.meta.glob<string>("../assets/races/*.jpg", { eager: true, query: "?url", import: "default" });
const viewOf = (race: RaceId) => VIEWS[`../assets/races/${race}.jpg`];

function raceHtml(run: Run) {
  return `<h1>Act ${roman(run.act)}: choose your enemy</h1><p class="lead">You fight this race for ${ACTS[run.act - 1].stages.length} missions. Races you don't choose may come back later.</p>
    <div class="races">${racesFor(run).map((id) => {
      const { name, text, boss, news, stages } = RACES[id];
      const kinds = [...new Set(stages.flatMap((s) => s.waves.flat().map((g) => g.alien)))].filter((k) => k !== boss);
      return `<button class="panel race ${id}" data-race="${id}"><img src="${viewOf(id)}" alt="" width="640" height="280"><span class="race-name"><b>${raceName(id)}</b> ${name}</span><span>${text}</span>${news.map((n) => `<span>${n}</span>`).join("")}<span class="aliens">${kinds.map((k) => `<i class="alien ${k}" title="${alienTraits(ALIENS[k]).join(", ") || "no special abilities"}">${ALIENS[k].name}</i>`).join("")}</span><span class="special">Boss: ${ALIENS[boss].name}</span></button>`;
    }).join("")}</div>`;
}

type RewardStep = "won" | "act" | "relic";
/** What there is to see after a won mission, one thing at a time. */
export const rewardSteps = (run: Run): RewardStep[] => ["won", ...(run.phase === "act" ? (["act"] as const) : []), "relic"];
const rewardStep = (run: Run, at: number) => rewardSteps(run)[Math.min(at, rewardSteps(run).length - 1)];

function rewardHtml(run: Run, at: number, icon: Icon) {
  const steps = rewardSteps(run);
  const step = rewardStep(run, at);
  const dots = `<p class="steps" aria-label="Step ${steps.indexOf(step) + 1} of ${steps.length}">${steps.map((s) => `<i class="${s === step ? "on" : ""}"></i>`).join("")}</p>`;
  return `${REWARD[step](run, icon)}${step === "relic" ? "" : '<button class="go" data-a="step">Continue</button>'}${dots}`;
}

const REWARD: Record<RewardStep, (run: Run, icon: Icon) => string> = {
  won: (run, icon) => {
    const kind = run.adapting!;
    const type = MUTATIONS[kind].resists!;
    const swarm = { ...run.swarm, [kind]: Math.min(MAX_MUTATION, (run.swarm[kind] ?? 0) + 1) };
    const before = run.log.at(-1)!.core;
    const row = (label: string, value: string) => `<dt>${label}</dt><dd>${value}</dd>`;
    return `<h1>${run.phase === "act" ? `${bossOf(run)} defeated` : "Victory"}</h1>
    <section class="panel note gains"><dl>${row("Reward", GENOME_KINDS.filter((g) => run.harvest[g]).map((g) => genomeChip(g, run.harvest[g]!)).join(""))}${before < run.core ? row("Core", `Repaired to ${run.core}/${run.maxCore}`) : ""}${row("Aliens", `<span>${mutationParts(kind, swarm[kind]!)[0].replace(type, `<span class="dmg ${type}">${type}</span>`)}</span>`)}</dl>
      ${towersHtml({ builder: run.builder, swarm, hybrids: run.hybrids, mods: modsOf(run.relics) }, own(run, icon))}</section>`;
  },
  act: (run) => `<h1>New in Act ${roman(run.act + 1)}</h1>
    <section class="panel note next-act">${[...ACTS[run.act].news, "Tougher aliens and more ore."].map((n) => `<p>${n}</p>`).join("")}</section>`,
  relic: (run) => {
    const strong = run.phase === "act";
    if (!run.offers.length)
      return `<h1>Relics not available</h1><p class="lead">The relics of this mission can't be restored. Your rewards are safe.</p><button class="go" data-a="renew">${canRenew(run) ? "Get new relics" : "Continue without a relic"}</button>`;
    return `<h1>Choose a ${strong ? "strong " : ""}relic</h1><p class="lead">${strong ? "Strong relics change a rule. Active for the rest of the run." : "Active for the rest of the run."}</p>
    <div class="choices${strong ? " strong" : ""}">${run.offers.map((r) => `<button class="panel relic" data-relic="${r}"><b>${RELICS[r].name}</b><span>${RELICS[r].text}</span></button>`).join("")}</div>`;
  },
};

function campHtml(run: Run) {
  const crew = run.relics.includes("crew");
  const { campUsed } = run;
  const repaired = campUsed === "repair" || campUsed === "both";
  const gathered = campUsed === "genomes" || campUsed === "both";
  const full = run.core >= run.maxCore;
  return `<h1>Camp</h1><p class="lead">${crew ? `Repair the core and take ${genomes(run)}. Field Crew lets you do both.` : `Choose one: repair the core or take ${genomes(run)}.`}</p>
    <div class="camp"><section class="panel note${gathered && !crew ? " spent" : ""}"><h3>Repair</h3><p>${repaired ? `Core repaired: ${run.core}/${run.maxCore}` : full ? "The core is at full HP." : `Core: ${run.core} → ${Math.min(run.maxCore, run.core + repairOf(run))}/${run.maxCore}`}</p>
      <button class="act" data-a="repair"${canRepair(run) ? "" : " disabled"}>Repair +${repairOf(run)} HP</button></section>
    <section class="panel note${repaired && !crew ? " spent" : ""}"><h3>Genomes</h3><p>${gathered ? "Taken. Use them in the Workshop." : `Take ${genomes(run)}${supplyOf(run) > 1 ? " of one type" : ""} for the Workshop.`}</p>
      <div class="gather">${GENOME_KINDS.map((g) => `<button class="act" data-gather="${g}" style="--g:${GENOMES[g].color}"${canGather(run) ? "" : " disabled"}>${genomeSign(g)}+${supplyOf(run)} ${GENOMES[g].name}</button>`).join("")}</div></section></div>
    <button class="go" data-a="leave">Leave camp</button>`;
}

const SAVING: Record<Saving, string> = {
  saving: '<p class="saving dim" role="status">Saving result…</p>',
  failed: '<p class="saving bad" role="status">The result is not saved yet. <button data-a="retry">Retry</button></p>',
  other: '<p class="saving bad" role="status">This run already ended in another tab. Only that result counts.</p>',
};

function resultHtml(run: Run, saving?: Saving) {
  const won = run.phase === "won";
  const per = ACTS[0].stages.length;
  const acts = run.races.map((r, i) => ({ name: RACES[r].name, log: run.log.slice(i * per, (i + 1) * per) })).filter((a) => a.log.length);
  const { best, opens } = run.counted ?? {};
  return `<h1>${won ? "Victory" : "Defeat"}</h1><p class="lead">${BUILDERS[run.builder].name}. ${won ? `You defeated the ${bossOf(run)} and completed the run.` : `Core destroyed in ${run.log.at(-1)?.name ?? "Landfall"}.`}</p>
    ${best || opens ? `<p class="gained">${[best && "New best result", opens && `${difficultyName(opens)} unlocked`].filter(Boolean).map((t) => `<b>${t}</b>`).join("")}</p>` : ""}${saving ? SAVING[saving] : ""}
    <div class="ways"><button class="go" data-a="new">New run</button>${run.counted?.daily ? copyButton : ""}</div>${run.daily && run.counted && !run.counted.daily ? `<p class="dim">Only your first finished daily run of the day counts.</p>` : ""}
    <table class="panel log"><tr><th>Mission</th><th>Killed</th><th>Ore mined</th><th>Core</th></tr>${acts.map((a) => `${acts.length > 1 ? `<tr class="act-row"><th colspan="4">${a.name}</th></tr>` : ""}${a.log.map((l) => `<tr><td>${l.name}</td><td>${l.kills}</td><td>${l.mined}</td><td>${l.core}</td></tr>`).join("")}`).join("")}</table>
    <section class="panel note"><h3>Alien mutations</h3>${swarmList(run.swarm)}</section>`;
}

const copyButton = '<button class="go plain" data-a="copy">Copy result</button>';
const ENDS = '<p class="ends">This ends your current run.</p>';
/** Who builds: all builders, and the towers of the one selected. */
function buildersHtml(on: BuilderId, icon: Icon) {
  const { text, towers } = BUILDERS[on];
  return `<div class="builders" role="radiogroup" aria-label="Builder">${BUILDER_IDS.map((b) => `<button class="panel builder" role="radio" aria-checked="${b === on}" data-builder="${b}"><img src="${icon(BUILDERS[b].towers[0])}" alt=""><b>${BUILDERS[b].name}</b></button>`).join("")}</div>
    <section class="panel note kit"><p>${text}.</p><ul>${towers.map((t) => `<li><img src="${icon(t)}" alt=""><span><b>${TOWERS[t].name}</b> ${TOWERS[t].type ? `<em class="dmg ${TOWERS[t].type}">${TOWERS[t].type}</em>` : ""}<small>${TOWERS[t].role}</small></span></li>`).join("")}</ul></section>`;
}

/** Head of a page behind the title. */
const back = '<div class="panel strip"><b class="game">Ion Bastion 2: Xeno</b><button data-a="title">Menu</button></div>';

function newHtml({ record, difficulty, builder }: Keep, open: boolean, icon: Icon) {
  const top = openTo(record);
  return `${back}<div class="page"><h1>Choose a builder</h1>${open ? ENDS : ""}${buildersHtml(builder, icon)}
    ${top ? `<h2>Difficulty</h2><p class="lead">Each difficulty also has all rules above it.</p><div class="levels" role="radiogroup" aria-label="Difficulty">${Array.from({ length: MAX_DIFFICULTY + 1 }, (_, d) => {
      const wins = record.wins[d];
      return `<button class="panel level${d <= difficulty ? " on" : ""}" role="radio" aria-checked="${d === difficulty}" data-level="${d}"${d > top ? " disabled" : ""}><b>${difficultyName(d)}</b><span>${d ? ruleText(d) : "No extra rules"}</span><small>${d > top ? `Win at ${difficultyName(d - 1)} to unlock` : wins ? `Won ${wins}×` : ""}</small></button>`;
    }).join("")}</div>` : ""}<div class="way-on"><button class="go" data-a="start">Start run</button></div></div>`;
}

function dailyHtml({ record, today, builder }: Keep, open: boolean, icon: Icon) {
  const done = record.daily?.day === today ? record.daily : undefined;
  return `${back}<div class="page"><h1>Daily run</h1><p class="lead">${dateText(today)}. Everyone gets the same choice of races and missions today.</p>${open ? ENDS : ""}
    <section class="panel note">${done ? `<h3>Your result</h3><p class="today">${resultText(done)}</p><p>${sidesText(done)}</p>${copyButton}<p class="dim">Only your first finished run of the day counts.</p>` : "<p>Normal difficulty. Only your first finished run of the day counts. A new daily run starts at 00:00 UTC.</p>"}</section>${buildersHtml(builder, icon)}
    <div class="way-on"><button class="go" data-a="daily-start">${done ? "Play again" : "Start daily run"}</button></div></div>`;
}

function historyHtml({ record }: Keep) {
  const { best, runs, wins } = record;
  const won = wins.map((n, d) => n && `<span>${difficultyName(d)} <b>${n}×</b></span>`).filter(Boolean);
  return `${back}<div class="page"><h1>History</h1>
    <section class="panel note"><h3>Best result</h3><p class="today">${best ? resultText(best) : "No finished run yet."}</p>${best ? `<p>${sidesText(best)}</p>` : ""}<h3>Wins</h3><p class="wins">${won.join("") || "None yet"}</p></section>
    <table class="panel log runs"><tr><th>Last runs</th><th>Builder</th><th>Result</th><th>Missions</th><th>Difficulty</th><th>Core</th></tr>${runs.map((r) => `<tr class="${r.won ? "won" : ""}"><td>${dateText(r.day)}${r.daily ? " <small>Daily</small>" : ""}</td><td title="${sidesText(r)}">${BUILDERS[r.builder ?? "gunner"].name}</td><td>${r.won ? "Victory" : "Defeat"}</td><td>${r.missions}</td><td>${r.difficulty || "Normal"}</td><td>${r.core}</td></tr>`).join("")}</table></div>`;
}

/** `asking`: the action that waits for its new key. */
function keysHtml(keymap: Keymap, asking?: Action, refused?: boolean) {
  const row = (a: Action) =>
    `<li><span>${actionText(a)}</span><button class="${a === asking ? "asking" : ""}" data-key="${a}" aria-label="${actionText(a)}: ${a === asking ? "press the new key" : keymap.html(a)}">${a === asking ? "Press a key" : keymap.html(a)}</button></li>`;
  return `${back}<div class="page"><h1>Controls</h1><p class="lead${refused ? " bad" : ""}" role="status">${refused ? "This key can't be used. Press another one." : "Select a key to change it. Esc cancels."}</p>
    <div class="keys">${GROUPS.map(([title, list]) => `<section class="panel"><h3>${title}</h3><ul>${list.map(row).join("")}</ul></section>`).join("")}</div>
    <button class="again" data-a="usual-keys">Reset to default</button></div>`;
}

/** Everything outside a mission: title, act map, rewards, camp and result. Pictures the run, never changes it. */
export class Screens {
  private root: HTMLElement;
  private tour: Tour;
  /** Open while the player is in the workshop. */
  private bench?: Bench;
  /** Whether the player has opened the workshop in the camp they are in. */
  private visited = false;
  private screen: Screen = "title";
  private run?: Run;
  private page: Page = "title";
  /** Chosen on the page for a new run. */
  private difficulty?: number;
  private builder?: BuilderId;
  /** Whether the missions on the map show everything about them; stays as the player left it. */
  private details = false;
  /** What the hint on the screen explains, and which steps of it were read. */
  private topic?: Topic;
  private read: string[] = [];
  /** The player has just asked for the hints again. */
  private again = false;
  /** On the page of the controls: what waits for a new key, and whether the last one could not be used. */
  private asking?: Action;
  private refused = false;
  /** How far the player has looked through what a mission brought. */
  private step = 0;

  constructor(host: HTMLElement, private actions: ScreenActions, private icon: Icon, private keep: () => Keep) {
    this.root = host.appendChild(Object.assign(document.createElement("main"), { className: "screen", hidden: true }));
    this.tour = new Tour(host, this.root, {
      next: ({ id, topic, step, of }) => {
        if (topic === "shop") this.bench = { ...this.bench!, read: [...(this.bench!.read ?? []), id] };
        else if (step === of) this.learned(topic);
        else this.read.push(id);
        this.draw();
      },
      skip: (hint) => {
        if (this.bench) this.bench = { ...this.bench, guide: undefined };
        actions.skip(hint);
        this.draw();
      },
    }, true);
    addEventListener("keydown", this.listen, true);
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
      if (!b || b.disabled) return;
      const { a, choose, relic, level, gather, rack, place, pick, grade, race, builder, key } = b.dataset;
      if (choose) {
        this.learned("map");
        return actions.choose(Number(choose));
      }
      if (race) return actions.race(race as RaceId);
      if (relic) return actions.relic(relic as RelicKind);
      if (gather || a === "repair" || a === "leave") this.learned("camp");
      if (gather) return actions.gather(gather as Genome);
      if (a === "close-shop" || (pick && pick in GENOMES)) this.learned("twin");
      if (a === "shop" || a === "close-shop") {
        this.bench = a === "shop" ? this.enter(this.run!) : undefined;
        this.visited ||= a === "shop" && this.run!.phase === "camp";
        this.root.scrollTop = 0;
        return this.draw();
      }
      if (this.bench) {
        const { bench } = this;
        if (rack) this.bench = { ...bench, tower: rack as TowerKind, pick: undefined, looked: true };
        if (place) this.bench = { ...bench, place: place as Place, pick: undefined, looked: true };
        if (pick) this.bench = { ...bench, pick: pick === bench.pick ? undefined : (pick as Bench["pick"]), looked: true };
        if (grade) this.bench = { ...bench, level: Number(grade) };
        if (pick && this.bench.pick) actions.preview(this.bench.tower, this.bench.pick, affordable(this.run!, this.bench));
        if (rack || place || pick || grade) return this.draw();
        if (a === "install" && bench.pick) return this.install(bench.tower, bench.pick);
      }
      if (builder) {
        this.builder = builder as BuilderId;
        actions.viewBuilder(this.builder, this.page === "daily");
        return this.draw();
      }
      if (level) {
        this.difficulty = Number(level);
        return this.draw();
      }
      if (a === "start") return actions.start(this.chosen(), this.team());
      if (a === "again") {
        actions.again();
        this.again = true;
        this.read = [];
        return this.draw();
      }
      if (a === "new" || a === "daily" || a === "history" || a === "keys") return this.turnTo(a);
      if (key) {
        this.asking = this.asking === key ? undefined : (key as Action);
        this.refused = false;
        return this.draw();
      }
      if (a === "usual-keys") {
        this.asking = undefined;
        actions.keymap.reset();
        return this.draw();
      }
      if (a === "daily-start") return actions.daily(this.team());
      if (a === "copy") {
        const { record, today } = this.keep();
        const result = this.screen === "run" ? resultOf(this.run!, today) : record.daily!;
        return void actions.copy(shareText(result)).then((ok) => (b.textContent = ok ? "Copied" : "Copying is blocked by the browser"));
      }
      if (a === "details") {
        this.details = !this.details;
        return this.draw();
      }
      if (a === "step") {
        this.step++;
        this.root.scrollTop = 0;
        return this.draw();
      }
      if (a === "resume" || a === "repair" || a === "leave" || a === "title" || a === "renew" || a === "retry") actions[a]();
    });
    this.root.addEventListener("pointerdown", (e) => {
      const stand = (e.target as HTMLElement).closest<HTMLElement>("[data-turn]");
      if (!stand) return;
      stand.setPointerCapture(e.pointerId);
      let x = e.clientX;
      stand.onpointermove = (move) => {
        actions.turn((move.clientX - x) * 0.011);
        x = move.clientX;
      };
      stand.onpointerup = stand.onpointercancel = () => (stand.onpointermove = null);
    });
  }

  /** The next key after a press on a field of the controls is the new one. */
  private listen = (e: KeyboardEvent) => {
    const { asking } = this;
    if (!asking || !this.open || this.page !== "keys") return;
    // Shift may be on its way to another sign, and with the others the key is the browser's.
    if (e.key === "Shift" || e.ctrlKey || e.metaKey || e.altKey) return;
    // Tab goes on to the next field.
    const leaves = e.key === "Escape" || e.key === "Tab";
    if (e.key !== "Tab") e.preventDefault();
    e.stopPropagation();
    this.refused = !leaves && !this.actions.keymap.assign(asking, e);
    if (!this.refused) this.asking = undefined;
    this.draw();
  };

  /** Lights the field the hint is about. The tour of the workshop ends for good when it has nothing more to say. */
  private lead() {
    const hint = this.advise();
    if (this.bench?.guide && hint?.topic !== "shop") this.bench = { ...this.bench, guide: undefined };
    this.topic = hint?.topic;
    if (hint) this.actions.hinted(hint.id);
    this.tour.show(hint);
  }

  /** What there is to explain where the player is. */
  private advise(): Hint | undefined {
    const { bench, run } = this;
    const { knows, touch } = this.keep();
    if (!run || this.screen !== "run" || this.page !== "title") return;
    if (bench) return (bench.guide && shopGuideOf(run, bench, touch)) || (knows("twin") ? undefined : twinGuideOf(run, bench, touch));
    return (!knows("map") && mapGuideOf(run, this.read)) || (knows("camp") ? undefined : campGuideOf(run));
  }

  /** Whoever does what a hint is about has understood it. */
  private learned(topic: Topic) {
    if (this.topic === topic) this.actions.learn(topic);
  }

  /** Opens the workshop, with a tour until something was bought on this device for the first time. */
  private enter(run: Run): Bench {
    return { ...openBench(run), ...(!this.keep().knows("shop") && untouched(run) && { guide: true }) };
  }

  /** Buys or fits what the player has tried on. It is on the model already, so nothing lights up again. */
  private install(tower: TowerKind, pick: PartId | Genome) {
    this.bench = { ...this.bench!, pick: undefined, looked: undefined };
    if (pick in GENOMES) return this.actions.splice(tower, pick as Genome);
    return this.actions[owns(this.run!, tower, pick as PartId) ? "fit" : "buy"](tower, pick as PartId);
  }

  show(screen: Screen, run?: Run) {
    if (screen !== this.screen || run?.column !== this.run?.column || run?.act !== this.run?.act) this.root.scrollTop = 0;
    if (run?.phase !== this.run?.phase || run?.column !== this.run?.column || run?.act !== this.run?.act) this.step = 0;
    const same = screen === "run" && !!run && run.phase === this.run?.phase && run.column === this.run.column && run.act === this.run.act;
    if (!same || !inWorkshop(run)) this.bench = undefined;
    if (screen === "run" && this.screen === "run" && run && opensShop(this.run, run) && !this.visited) this.bench = { ...this.enter(run), auto: true };
    if (!same) this.visited = false;
    this.screen = screen;
    this.run = run;
    this.page = "title";
    this.again = this.refused = false;
    this.asking = undefined;
    this.difficulty = this.builder = undefined;
    this.root.hidden = false;
    this.draw();
  }

  /** Something the page shows has changed without the player: a result was saved. `run`: what it brought. */
  update(run?: Run) {
    if (run && run.runId === this.run?.runId) this.run = run;
    if (this.open && this.shows()) this.draw();
  }
  /** Whether anything about results is on the page. */
  private shows() {
    return this.page !== "title" || this.screen === "title" || !this.run || isOver(this.run);
  }

  hide() {
    this.root.hidden = true;
    this.bench = undefined;
    this.topic = undefined;
    this.tour.show();
    this.actions.exhibit();
  }

  get open() {
    return !this.root.hidden;
  }

  /** What the player sees, for the data layer. */
  get name(): ScreenName {
    if (this.page !== "title") return this.page;
    const { run } = this;
    if (this.screen === "title" || !run) return "title";
    if (this.bench) return "workshop";
    return isOver(run) ? "result" : run.phase === "act" ? "reward" : (run.phase as "race" | "map" | "reward" | "camp");
  }

  /** Whether the workshop opened without being asked for. */
  get auto() {
    return !!this.bench?.auto;
  }

  private turnTo(page: Page) {
    this.page = page;
    this.asking = undefined;
    this.refused = false;
    this.root.scrollTop = 0;
    this.draw();
  }

  private get unfinished() {
    return !!this.run && !isOver(this.run);
  }

  private chosen() {
    const { record, difficulty } = this.keep();
    return Math.min(this.difficulty ?? difficulty, openTo(record));
  }

  private team() {
    return this.builder ?? this.keep().builder;
  }

  /** Draws the page anew. With the keyboard the focus stays on the same button, or goes to the way on when that is gone. */
  private draw() {
    const old = document.activeElement;
    const had = this.root.contains(old) ? [...old!.attributes].filter((x) => x.name.startsWith("data-")).map((x) => `[${x.name}="${x.value}"]`).join("") : "";
    // Lists keep their place while something in them is chosen.
    const lists = [".details", ".racks"].map((s) => [s, this.root.querySelector(s)?.scrollTop ?? 0] as const);
    this.write();
    for (const [s, top] of lists) this.root.querySelector(s)?.scrollTo(0, top);
    this.actions.exhibit(this.bench && this.run && exhibitOf(this.run, this.bench));
    if (byKeys()) this.refocus(had);
    this.lead();
  }

  private refocus(had: string) {
    const same = had ? this.root.querySelector<HTMLButtonElement>(`button${had}`) : null;
    (same && !same.disabled ? same : this.root.querySelector<HTMLElement>(".page .relic, .go:not(:disabled), [data-a=close-shop]"))?.focus({ preventScroll: !same });
  }

  private write() {
    const { run } = this;
    const keep = { ...this.keep(), builder: this.team() };
    const open = this.unfinished;
    const title = !run || this.screen === "title";
    this.root.className = `screen${title && this.page === "title" ? " title" : ""}`;
    if (this.page !== "title") {
      this.root.innerHTML = this.page === "new"
        ? newHtml({ ...keep, difficulty: this.chosen() }, open, this.icon)
        : this.page === "daily"
        ? dailyHtml(keep, open, this.icon)
        : this.page === "keys"
        ? keysHtml(this.actions.keymap, this.asking, this.refused)
        : historyHtml(keep);
      return;
    }
    if (title || !run) {
      this.root.innerHTML = `<div class="name"><p>Ion Bastion 2</p><h1>Xeno</h1><p class="pitch">Defend the core against aliens that adapt to your damage.</p>
        <div class="main-ways">${open ? `<button class="go" data-a="resume">Continue run</button>` : ""}
        <button class="go${open ? " plain" : ""}" data-a="new">${open ? "New run" : "Start run"}</button></div>
        ${keep.record.runs.length ? `<div class="more-ways"><button class="go plain" data-a="daily">Daily run</button><button class="go plain" data-a="history">History</button></div><p class="best">Best result: ${resultText(keep.record.best!)}</p>` : ""}${keep.saving && keep.saving !== "other" ? SAVING[keep.saving] : ""}${keep.unsaved ? `<p class="best bad">${UNSAVED}</p>` : ""}${this.again ? '<p class="best" role="status">Hints are on again.</p>' : ""}<div class="small-ways">${!this.again && keep.hinted ? '<button class="again" data-a="again">Show hints again</button>' : ""}<button class="again controls-way" data-a="keys">Controls</button></div></div><p class="imprint">Version ${versionText(version)} <a href="licenses.txt" target="_blank" rel="noopener">Licenses</a></p>`;
      return;
    }
    if (this.bench) {
      this.root.className = "screen in-shop";
      this.root.innerHTML = workshopHtml(run, this.bench, own(run, this.icon), GENOME_KINDS.map((g) => genomeChip(g, run.genomes[g])).join(""));
      return;
    }
    const body =
      run.phase === "race"
        ? raceHtml(run)
        : run.phase === "map"
        ? `${track(run)}<div class="stops">${actOf(run)[run.column].map((s, i) => stopCard(run, s, i, this.icon, this.details)).join("")}</div>`
        : run.phase === "reward" || run.phase === "act"
          ? rewardHtml(run, this.step, this.icon)
          : run.phase === "camp"
            ? campHtml(run)
            : resultHtml(run, keep.saving);
    this.root.innerHTML = `${status(run, (run.phase === "reward" || run.phase === "act") && rewardStep(run, this.step) !== "relic")}<div class="page">${body}</div>`;
  }
}
