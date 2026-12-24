import { RACES } from "../content/races";
import { ACTS } from "../content/act";
import { version } from "../../package.json";
import { RUN } from "../content/act";
import { ALIENS } from "../content/aliens";
import { MAX_DIFFICULTY, difficultyName, ruleText, rulesTo } from "../content/difficulty";
import { GENOMES, GENOME_KINDS } from "../content/genomes";
import { MAX_MUTATION, MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { RELICS, modsOf } from "../content/relics";
import { BUILDERS, BUILDER_IDS, towersOf } from "../content/builders";
import { TOWERS } from "../content/towers";
import { DAMAGE_TYPES, type Run, type Stop, actOf, canGather, canRepair, forecast, inWorkshop, newsOf, raceOf, racesFor, owns, repairOf, supplyOf } from "../run/run";
import { MISSION_COUNT, type Result, type RunRecord, isOver, openTo, resultOf } from "../run/record";
import { wavesOf } from "../run/waves";
import { PARTS } from "../content/parts";
import { type Genes, genesOf, graftsOf } from "../sim/mutation";
import type { AlienKind, BuilderId, GameMap, Genome, MutationKind, PartId, RaceId, RelicKind, Swarm, TowerKind } from "../sim/types";
import { alienTraits, graftText, mutationName, mutationText, partText, roman, specialText } from "./facts";
import { byKeys } from "./keys";
import { damageBar, sharesOf, towersHtml } from "./swarm";
import type { ScreenName } from "../telemetry/events";
import { type Bench, type Place, affordable, canSpend, exhibitOf, openBench, workshopHtml } from "./workshop";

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
  splice: (tower: TowerKind, genome: Genome) => void;
  buy: (tower: TowerKind, part: PartId) => void;
  /** Puts an owned part in or takes it out. */
  fit: (tower: TowerKind, part: PartId) => void;
  gather: (genome: Genome) => void;
  /** An option is being tried on. */
  preview: (tower: TowerKind, option: PartId | Genome, affordable: boolean) => void;
  /** Shows a tower in the workshop; without one the board comes back. */
  exhibit: (what?: ReturnType<typeof exhibitOf>) => void;
  /** Turns it, in radians. */
  turn: (by: number) => void;
  repair: () => void;
  leave: () => void;
  title: () => void;
}
export type Screen = "title" | "run";
/** What the title leads to. */
type Page = "title" | "new" | "daily" | "history";
/** What outlives a run. */
export interface Keep {
  record: RunRecord;
  /** Today's date (UTC). */
  today: string;
  /** Chosen last. */
  difficulty: number;
  builder: BuilderId;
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

const chip = (g: Genome, n: number) => `<span class="genome" style="--g:${GENOMES[g].color}" title="${GENOMES[g].role}">${n} ${GENOMES[g].name}</span>`;

function status(run: Run, icon: Icon) {
  const changed = towersOf(run).filter((t) => run.hybrids[t] || run.parts?.[t]?.length);
  return `<div class="panel strip">
    <span class="core">Core <b>${run.core}/${run.maxCore}</b></span>
    <span class="genomes">${GENOME_KINDS.map((g) => chip(g, run.genomes[g])).join("")}</span>
    ${tags(run)}
    ${changed.length ? `<span class="hybrids">${changed.map((t) => `<img src="${own(run, icon)(t)}" alt="${TOWERS[t].name}" title="${outfitText(run, t)}">`).join("")}</span>` : ""}
    ${run.relics.length ? `<span class="relics">${run.relics.map((r) => `<i title="${RELICS[r].text}">${RELICS[r].name}</i>`).join("")}</span>` : ""}
    <span class="ends-strip">${inWorkshop(run) ? `<button class="to-shop${canSpend(run) ? " new" : ""}" data-a="shop">Workshop</button>` : ""}<button data-a="title">Menu</button></span></div>`;
}

/** A tower with everything on it, in one sentence. */
function outfitText(run: Run, t: TowerKind) {
  const grafts = graftsOf(run, t);
  const what = [...grafts.map(graftText), ...(run.parts?.[t] ?? []).map((p) => `${PARTS[p].name}: ${partText(p)}`)];
  return `${grafts[0]?.name ?? TOWERS[t].name}${run.potent?.includes(t) ? ", mutation II" : ""}. ${what.join(". ")}`;
}

/** What makes a run different from a normal one. */
const tags = (run: Run) =>
  [
    run.difficulty && `<span class="tag" title="${rulesTo(run.difficulty).join(". ")}">${difficultyName(run.difficulty)}</span>`,
    run.daily && `<span class="tag" title="Same choice of races and missions for everyone on ${dateText(run.daily)}">Daily run</span>`,
  ].filter(Boolean).join("");

const dateText = (day: string) => new Date(day).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
export function resultText(r: Result) {
  const at = r.difficulty ? ` at difficulty ${r.difficulty}` : "";
  return r.won ? `Victory${at} with ${r.core}/${r.maxCore} core HP` : `Defeat${at} after ${r.missions} of ${MISSION_COUNT} missions`;
}
/** Who played against whom. Results from before the choice belong to the Gunner. */
export const sidesText = ({ builder = "gunner", races = [] }: Pick<Result, "builder" | "races">) => `${BUILDERS[builder].name}${races.length ? ` against ${races.map(raceName).join(", ")}` : ""}`;
export const shareText = (r: Result) => `Ion Bastion 2: Xeno, daily run ${r.day}\n${resultText(r)}\n${sidesText(r)}`;
export const raceName = (r: RaceId) => r[0].toUpperCase() + r.slice(1);

/** "0.5.0-beta" reads "0.5 Beta". */
export const versionText = (v: string) => v.replace(/\.0(?=-|$)/, "").replace(/-(\w)/, (_, c: string) => ` ${c.toUpperCase()}`);

const bossOf = (run: Pick<Run, "act" | "races">, act = run.act) => ALIENS[RACES[run.races[act - 1]].boss].name;
/** What the card of the last stop says. */
export const bossText = (run: Pick<Run, "act" | "races">) => `Boss: ${bossOf(run)}. Win to ${run.act < ACTS.length ? `reach Act ${roman(run.act + 1)}` : "complete the run"}.`;
const stopName = (stop: Stop) => (stop.kind === "camp" ? "Camp" : stop.map.name);
const isBoss = (run: Run, stop: Stop) => stop.kind === "mission" && stop.stage === raceOf(run).stages.length - 1;

function track(run: Run) {
  return `<h1 class="act-name"><small>Act ${roman(run.act)}</small> ${raceOf(run).name}</h1><ol class="track">${actOf(run)
    .map((lanes, i) => {
      const state = i < run.column ? "done" : i === run.column ? "here" : "ahead";
      const lost = i < run.column;
      return `<li class="${state}">${lanes.map((s) => `<span class="${s.kind}${isBoss(run, s) ? " boss-stop" : ""}${s.kind === "mission" && s.elite ? " elite" : ""}">${isBoss(run, s) ? "Boss" : stopName(s)}</span>`).join(lost ? "" : "<small>or</small>")}</li>`;
    })
    .join("")}</ol>`;
}

function stopCard(run: Run, stop: Stop, lane: number, icon: Icon) {
  if (stop.kind === "camp") return `<article class="panel stop"><h2>Camp</h2><p>${run.relics.includes("crew") ? `Repair the core (+${repairOf(run)} HP) and take ${genomes(run)}.` : `Choose one: repair the core (+${repairOf(run)} HP) or take ${genomes(run)}.`}</p><button class="go" data-choose="${lane}">Enter camp</button></article>`;
  const { waves, specials } = wavesOf(run, stop.stage, lane);
  const kinds = [...new Set(waves.flat().map((g) => g.alien))] as AlienKind[];
  return `<article class="panel stop${stop.elite ? " elite" : ""}">
    <header><div><h2>${stop.map.name}</h2><p>${stop.elite ? `Elite: aliens have +${Math.round((RUN.elite.toughness - 1) * 100)}% HP. Double genome reward.` : isBoss(run, stop) ? bossText(run) : `${waves.length} waves`}</p>${specials.map((s) => `<p class="special">${specialText(s)}</p>`).join("")}</div>${sketch(stop.map)}</header>
    <div class="stop-body"><section><h3>Alien mutations</h3>${towersHtml({ builder: run.builder, swarm: forecast(run, stop), hybrids: run.hybrids, mods: modsOf(run.relics) }, own(run, icon))}${swarmList(forecast(run, stop), newsOf(run, stop))}</section>
    <section><h3>Aliens</h3><p class="aliens">${kinds.map((k) => `<span class="alien ${k}" title="${alienTraits(ALIENS[k]).join(", ") || "no special abilities"}">${ALIENS[k].name}</span>`).join("")}</p></section></div>
    <button class="go" data-choose="${lane}">Start mission</button></article>`;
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

type RewardStep = "act" | "swarm" | "harvest" | "relic";
/** What there is to see after a won mission, one thing at a time. */
const rewardSteps = (run: Run): RewardStep[] => [
  ...(run.phase === "act" ? (["act"] as const) : []),
  "swarm",
  ...(GENOME_KINDS.some((g) => run.harvest[g]) ? (["harvest"] as const) : []),
  "relic",
];

function rewardHtml(run: Run, at: number, icon: Icon) {
  const steps = rewardSteps(run);
  const step = steps[Math.min(at, steps.length - 1)];
  const dots = `<p class="steps" aria-label="Step ${steps.indexOf(step) + 1} of ${steps.length}">${steps.map((s) => `<i class="${s === step ? "on" : ""}"></i>`).join("")}</p>`;
  return `${REWARD[step](run, icon)}${step === "relic" ? "" : '<button class="go" data-a="step">Continue</button>'}${dots}`;
}

const REWARD: Record<RewardStep, (run: Run, icon: Icon) => string> = {
  act: (run) => {
    const last = run.log.at(-1)!;
    return `<h1>${bossOf(run)} defeated</h1><p class="lead">${last.core < run.core ? `Core repaired: ${last.core} → ${run.core}/${run.maxCore}` : `Core: ${run.core}/${run.maxCore}`}</p>
    <section class="panel note next-act"><h3>New in Act ${roman(run.act + 1)}</h3>${[...ACTS[run.act].news, "Tougher aliens and more ore."].map((n) => `<p>${n}</p>`).join("")}</section>`;
  },
  swarm: (run, icon) => {
    const kind = run.adapting!;
    const type = MUTATIONS[kind].resists!;
    const swarm = { ...run.swarm, [kind]: Math.min(MAX_MUTATION, (run.swarm[kind] ?? 0) + 1) };
    const level = swarm[kind]!;
    const had = run.swarm[kind] ?? 0;
    const { dealt } = run;
    const shares = dealt && sharesOf(dealt);
    return `<h1>Aliens adapted</h1><p class="lead">Aliens gain resistance to the damage type you used most.</p>
    <section class="panel note adapts">${dealt ? `<h3>Damage dealt</h3>${damageBar(dealt)}<p class="legend">${DAMAGE_TYPES.filter((t) => shares![t]).map((t) => `<span class="dmg ${t}">${t} <b>${shares![t]}%</b></span>`).join("")}</p>` : ""}
      <p class="answer">You dealt mostly <span class="dmg ${type}">${type} damage</span>. ${level === had ? "This mutation is already at its max level" : had ? "Mutation upgraded" : "New mutation"}: <b>${mutationText(kind, level)}</b> <small>${mutationName(kind, level)}</small></p>
      <h3>Your towers next mission</h3>${towersHtml({ builder: run.builder, swarm, hybrids: run.hybrids, mods: modsOf(run.relics) }, own(run, icon)) || "<p>No effect on your towers.</p>"}</section>`;
  },
  harvest: (run) => `<h1>Genomes collected</h1><p class="lead">Every mission gives ${RUN.spoils === 1 ? "one" : RUN.spoils}, mutated aliens drop more.</p>
    <section class="panel note"><p class="gains">${GENOME_KINDS.filter((g) => run.harvest[g]).map((g) => `<span>${chip(g, run.harvest[g]!)}<small>${GENOMES[g].role}</small></span>`).join("")}</p>
    <p>Use them in the Workshop before a mission: weapon parts cost genomes of any type, ${RUN.parts[0]} for the first of a tower. A mutation adds the effect above to a tower, and it ignores most resistances.</p></section>`,
  relic: (run) => {
    const strong = run.phase === "act";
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
      <div class="gather">${GENOME_KINDS.map((g) => `<button class="act" data-gather="${g}" style="--g:${GENOMES[g].color}"${canGather(run) ? "" : " disabled"}>+${supplyOf(run)} ${GENOMES[g].name}</button>`).join("")}</div></section></div>
    <button class="go" data-a="leave">Leave camp</button>`;
}

function resultHtml(run: Run) {
  const won = run.phase === "won";
  const per = ACTS[0].stages.length;
  const acts = run.races.map((r, i) => ({ name: RACES[r].name, log: run.log.slice(i * per, (i + 1) * per) })).filter((a) => a.log.length);
  const { best, opens } = run.counted ?? {};
  return `<h1>${won ? "Victory" : "Defeat"}</h1><p class="lead">${BUILDERS[run.builder].name}. ${won ? `You defeated the ${bossOf(run)} and completed the run.` : `Core destroyed in ${run.log.at(-1)?.name ?? "Landfall"}.`}</p>
    ${best || opens ? `<p class="gained">${[best && "New best result", opens && `${difficultyName(opens)} unlocked`].filter(Boolean).map((t) => `<b>${t}</b>`).join("")}</p>` : ""}
    <div class="ways"><button class="go" data-a="new">New run</button>${run.counted?.daily ? copyButton : ""}</div>${run.daily && !run.counted?.daily ? `<p class="dim">Only your first finished daily run of the day counts.</p>` : ""}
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

/** Everything outside a mission: title, act map, rewards, camp and result. Pictures the run, never changes it. */
export class Screens {
  private root: HTMLElement;
  /** Open while the player is in the workshop. */
  private bench?: Bench;
  private screen: Screen = "title";
  private run?: Run;
  private page: Page = "title";
  /** Chosen on the page for a new run. */
  private difficulty?: number;
  private builder?: BuilderId;
  /** How far the player has looked through what a mission brought. */
  private step = 0;

  constructor(host: HTMLElement, private actions: ScreenActions, private icon: Icon, private keep: () => Keep) {
    this.root = host.appendChild(Object.assign(document.createElement("main"), { className: "screen", hidden: true }));
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
      if (!b || b.disabled) return;
      const { a, choose, relic, level, gather, rack, place, pick, grade, race, builder } = b.dataset;
      if (choose) return actions.choose(Number(choose));
      if (race) return actions.race(race as RaceId);
      if (relic) return actions.relic(relic as RelicKind);
      if (gather) return actions.gather(gather as Genome);
      if (a === "shop" || a === "close-shop") {
        this.bench = a === "shop" ? openBench(this.run!) : undefined;
        this.root.scrollTop = 0;
        return this.draw();
      }
      if (this.bench) {
        const { bench } = this;
        if (rack) this.bench = { ...bench, tower: rack as TowerKind, pick: undefined };
        if (place) this.bench = { ...bench, place: place as Place, pick: undefined };
        if (pick) this.bench = { ...bench, pick: pick === bench.pick ? undefined : (pick as Bench["pick"]) };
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
      if (a === "new" || a === "daily" || a === "history") return this.turnTo(a);
      if (a === "daily-start") return actions.daily(this.team());
      if (a === "copy") {
        const { record, today } = this.keep();
        const result = this.screen === "run" ? resultOf(this.run!, today) : record.daily!;
        return void actions.copy(shareText(result)).then((ok) => (b.textContent = ok ? "Copied" : "Copying is blocked by the browser"));
      }
      if (a === "step") {
        this.step++;
        this.root.scrollTop = 0;
        return this.draw();
      }
      if (a === "resume" || a === "repair" || a === "leave" || a === "title") actions[a]();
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

  /** Buys or fits what the player has tried on. It is on the model already, so nothing lights up again. */
  private install(tower: TowerKind, pick: PartId | Genome) {
    this.bench = { ...this.bench!, pick: undefined };
    if (pick in GENOMES) return this.actions.splice(tower, pick as Genome);
    return this.actions[owns(this.run!, tower, pick as PartId) ? "fit" : "buy"](tower, pick as PartId);
  }

  show(screen: Screen, run?: Run) {
    if (screen !== this.screen || run?.column !== this.run?.column || run?.act !== this.run?.act) this.root.scrollTop = 0;
    if (run?.phase !== this.run?.phase || run?.column !== this.run?.column || run?.act !== this.run?.act) this.step = 0;
    if (screen !== "run" || !run || !inWorkshop(run) || run.phase !== this.run?.phase || run.column !== this.run.column || run.act !== this.run.act) this.bench = undefined;
    this.screen = screen;
    this.run = run;
    this.page = "title";
    this.difficulty = this.builder = undefined;
    this.root.hidden = false;
    this.draw();
  }

  hide() {
    this.root.hidden = true;
    this.bench = undefined;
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

  private turnTo(page: Page) {
    this.page = page;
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
    if (!byKeys()) return;
    const same = had ? this.root.querySelector<HTMLButtonElement>(`button${had}`) : null;
    (same && !same.disabled ? same : this.root.querySelector<HTMLElement>(".page .relic, .go:not(:disabled)"))?.focus({ preventScroll: !same });
  }

  private write() {
    const { run } = this;
    const keep = { ...this.keep(), builder: this.team() };
    const open = this.unfinished;
    const title = !run || this.screen === "title";
    this.root.className = `screen${title && this.page === "title" ? " title" : ""}`;
    if (this.page !== "title") {
      this.root.innerHTML = this.page === "new" ? newHtml({ ...keep, difficulty: this.chosen() }, open, this.icon) : this.page === "daily" ? dailyHtml(keep, open, this.icon) : historyHtml(keep);
      return;
    }
    if (title || !run) {
      this.root.innerHTML = `<div class="name"><p>Ion Bastion 2</p><h1>Xeno</h1><p class="pitch">Defend the core against aliens that adapt to your damage.</p>
        <div class="main-ways">${open ? `<button class="go" data-a="resume">Continue run</button>` : ""}
        <button class="go${open ? " plain" : ""}" data-a="new">${open ? "New run" : "Start run"}</button></div>
        ${keep.record.runs.length ? `<div class="more-ways"><button class="go plain" data-a="daily">Daily run</button><button class="go plain" data-a="history">History</button></div><p class="best">Best result: ${resultText(keep.record.best!)}</p>` : ""}</div><p class="imprint">Version ${versionText(version)} <a href="licenses.txt" target="_blank" rel="noopener">Licenses</a></p>`;
      return;
    }
    if (this.bench) {
      this.root.className = "screen in-shop";
      this.root.innerHTML = workshopHtml(run, this.bench, own(run, this.icon), GENOME_KINDS.map((g) => chip(g, run.genomes[g])).join(""));
      return;
    }
    const body =
      run.phase === "race"
        ? raceHtml(run)
        : run.phase === "map"
        ? `${track(run)}<div class="stops">${actOf(run)[run.column].map((s, i) => stopCard(run, s, i, this.icon)).join("")}</div>`
        : run.phase === "reward" || run.phase === "act"
          ? rewardHtml(run, this.step, this.icon)
          : run.phase === "camp"
            ? campHtml(run)
            : resultHtml(run);
    this.root.innerHTML = `${status(run, this.icon)}<div class="page">${body}</div>`;
  }
}
