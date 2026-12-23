import { RUN } from "../content/act";
import { ALIENS } from "../content/aliens";
import { GENOMES, GENOME_KINDS, HYBRIDS, second } from "../content/genomes";
import { ACTS } from "../content/missions";
import { MAX_MUTATION, MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { RELICS, modsOf } from "../content/relics";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { DAMAGE_TYPES, type Run, type Step, type Stop, actOf, canRepair, canSplice, forecast, newsOf, splicePrice, stepOf } from "../run/run";
import { wavesOf } from "../run/waves";
import { type Genes, genesOf, graftsOf } from "../sim/mutation";
import type { AlienKind, GameMap, Genome, MutationKind, RelicKind, Swarm, TowerKind } from "../sim/types";
import { alienTraits, graftText, mutationName, mutationText, roman, specialText, upgradeText } from "./facts";
import { damageBar, sharesOf, towersHtml } from "./swarm";

export interface ScreenActions {
  start: () => void;
  resume: () => void;
  choose: (lane: number) => void;
  relic: (relic: RelicKind) => void;
  splice: (tower: TowerKind, genome: Genome) => void;
  repair: () => void;
  leave: () => void;
  title: () => void;
}
export type Screen = "title" | "run";
type Icon = (kind: TowerKind, genes?: Genes) => string;
/** Pictures of the towers as this run has them. */
const own = (run: Run, icon: Icon) => (t: TowerKind) => icon(t, genesOf(run, t));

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
  const hybrids = Object.entries(run.hybrids) as [TowerKind, Genome][];
  return `<div class="panel strip">
    <span class="core">Core <b>${run.core}/${run.maxCore}</b></span>
    <span class="genomes">${GENOME_KINDS.map((g) => chip(g, run.genomes[g])).join("")}</span>
    ${hybrids.length ? `<span class="hybrids">${hybrids.map(([t, g]) => `<img src="${own(run, icon)(t)}" alt="${HYBRIDS[t][g].name}" title="${HYBRIDS[t][g].name}${run.potent?.includes(t) ? ", mutation II" : ""}: ${graftsOf(run, t).map(graftText).join(". ")}">`).join("")}</span>` : ""}
    ${run.relics.length ? `<span class="relics">${run.relics.map((r) => `<i title="${RELICS[r].text}">${RELICS[r].name}</i>`).join("")}</span>` : ""}
    <button data-a="title">Menu</button></div>`;
}

const bossOf = (act: number) => ALIENS[ACTS[act - 1].boss].name;
/** What the card of the last stop says. */
export const bossText = (act: number) => `Boss: ${bossOf(act)}. Win to ${act < ACTS.length ? `reach Act ${roman(act + 1)}` : "complete the run"}.`;
const stopName = (stop: Stop) => (stop.kind === "camp" ? "Camp" : stop.map.name);
const isBoss = (run: Run, stop: Stop) => stop.kind === "mission" && stop.stage === ACTS[run.act - 1].missions.length - 1;

function track(run: Run) {
  return `<h1 class="act-name"><small>Act ${roman(run.act)}</small> ${ACTS[run.act - 1].name}</h1><ol class="track">${actOf(run.seed, run.act)
    .map((lanes, i) => {
      const state = i < run.column ? "done" : i === run.column ? "here" : "ahead";
      const lost = i < run.column;
      return `<li class="${state}">${lanes.map((s) => `<span class="${s.kind}${isBoss(run, s) ? " boss-stop" : ""}${s.kind === "mission" && s.elite ? " elite" : ""}">${isBoss(run, s) ? "Boss" : stopName(s)}</span>`).join(lost ? "" : "<small>or</small>")}</li>`;
    })
    .join("")}</ol>`;
}

function stopCard(run: Run, stop: Stop, lane: number, icon: Icon) {
  if (stop.kind === "camp") return `<article class="panel stop"><h2>Camp</h2><p>${run.relics.includes("crew") ? `Repair the core (+${RUN.repair} HP) and mutate towers.` : `Choose one: repair the core (+${RUN.repair} HP) or mutate towers.`}</p><button class="go" data-choose="${lane}">Enter camp</button></article>`;
  const { waves, specials } = wavesOf(run, stop.stage, lane);
  const kinds = [...new Set(waves.flat().map((g) => g.alien))] as AlienKind[];
  return `<article class="panel stop${stop.elite ? " elite" : ""}">
    <header><div><h2>${stop.map.name}</h2><p>${stop.elite ? `Elite: aliens have +${Math.round((RUN.elite.toughness - 1) * 100)}% HP. Double genome reward.` : isBoss(run, stop) ? bossText(run.act) : `${waves.length} waves`}</p>${specials.map((s) => `<p class="special">${specialText(s)}</p>`).join("")}</div>${sketch(stop.map)}</header>
    <div class="stop-body"><section><h3>Alien mutations</h3>${towersHtml({ swarm: forecast(run, stop), hybrids: run.hybrids, mods: modsOf(run.relics) }, own(run, icon))}${swarmList(forecast(run, stop), newsOf(run, stop))}</section>
    <section><h3>Aliens</h3><p class="aliens">${kinds.map((k) => `<span class="alien ${k}" title="${alienTraits(ALIENS[k]).join(", ") || "no special abilities"}">${ALIENS[k].name}</span>`).join("")}</p></section></div>
    <button class="go" data-choose="${lane}">Start mission</button></article>`;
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
    const next = ACTS[run.act];
    return `<h1>${bossOf(run.act)} defeated</h1><p class="lead">${last.core < run.core ? `Core repaired: ${last.core} → ${run.core}/${run.maxCore}` : `Core: ${run.core}/${run.maxCore}`}</p>
    <section class="panel note next-act"><h3>Act ${roman(run.act + 1)}: ${next.name}</h3><p>New maps and new aliens.</p>${next.news.map((n) => `<p>${n}</p>`).join("")}</section>`;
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
      <h3>Your towers next mission</h3>${towersHtml({ swarm, hybrids: run.hybrids, mods: modsOf(run.relics) }, own(run, icon)) || "<p>No effect on your towers.</p>"}</section>`;
  },
  harvest: (run) => `<h1>Genomes collected</h1><p class="lead">Dropped by mutated aliens.</p>
    <section class="panel note"><p class="gains">${GENOME_KINDS.filter((g) => run.harvest[g]).map((g) => `<span>${chip(g, run.harvest[g]!)}<small>${GENOMES[g].role}</small></span>`).join("")}</p>
    <p>Use them in a camp to mutate your towers. Mutated towers gain this effect and ignore most resistances.</p></section>`,
  relic: (run) => {
    const strong = run.phase === "act";
    return `<h1>Choose a ${strong ? "strong " : ""}relic</h1><p class="lead">${strong ? "Strong relics change a rule. Active for the rest of the run." : "Active for the rest of the run."}</p>
    <div class="choices${strong ? " strong" : ""}">${run.offers.map((r) => `<button class="panel relic" data-relic="${r}"><b>${RELICS[r].name}</b><span>${RELICS[r].text}</span></button>`).join("")}</div>`;
  },
};

const STEPS: Record<Step, string> = { mutate: "Mutate", replace: "Replace", upgrade: "Upgrade to II", add: "Add", swap: "Replace second" };

function campHtml(run: Run, genome: Genome, icon: Icon) {
  const crew = run.relics.includes("crew");
  const repaired = run.campUsed === "repair" || run.campUsed === "both";
  const why = run.campUsed === "repair" && !crew ? "You already repaired the core in this camp" : run.genomes[genome] < RUN.spliceGenomes ? `Needs ${RUN.spliceGenomes} ${GENOMES[genome].name} genome${RUN.spliceGenomes > 1 ? "s" : ""}. Mutated aliens drop them` : run.act > 2 ? `Mutation II costs ${RUN.second} genomes, a second genome ${RUN.twin}. A tower uses both genomes at once.` : run.act > 1 ? `Mutation II costs ${RUN.second} genomes. A new genome starts at mutation I again.` : "";
  const full = run.core >= run.maxCore;
  return `<h1>Camp</h1><p class="lead">${crew ? "Repair the core and mutate towers. Field Crew lets you do both." : "Choose one: repair the core or mutate towers."}</p>
    <div class="camp"><section class="panel note"><h3>Repair</h3><p>${repaired ? `Core repaired: ${run.core}/${run.maxCore}` : full ? "The core is at full HP." : `Core: ${run.core} → ${Math.min(run.maxCore, run.core + RUN.repair)}/${run.maxCore}`}</p>
      <button class="act" data-a="repair"${canRepair(run) ? "" : " disabled"}>Repair +${RUN.repair} HP</button>${run.campUsed === "splice" && !crew ? '<p class="dim">You already mutated a tower in this camp.</p>' : ""}</section>
    <section class="panel lab" style="--g:${GENOMES[genome].color}"><header><h3>Tower Lab</h3><div class="seg3">${GENOME_KINDS.map((g) => `<button data-genome="${g}" class="${g === genome ? "on" : ""}" style="--g:${GENOMES[g].color}">${GENOMES[g].name} <b>${run.genomes[g]}</b></button>`).join("")}</div></header>
      <p>${GENOMES[genome].role}. Mutated towers ignore most resistances. Applies to all towers of this type for the rest of the run.</p>
      <div class="splices">${TOWER_KINDS.map((t) => {
        const graft = HYBRIDS[t][genome];
        const has = run.hybrids[t] === genome;
        const full = has && !!run.potent?.includes(t);
        const twin = run.twins?.[t] === genome;
        const step = stepOf(run, t, genome);
        const price = splicePrice(run, t, genome);
        // A tower that can grow on shows what it gets.
        const text = has && !full && price ? upgradeText(graft, second(graft)) : graftText(full ? second(graft) : graft);
        const look: Genes = step === "add" || step === "swap" || twin ? { ...genesOf(run, t), twin: genome } : { genome, second: full, twin: has ? run.twins?.[t] : undefined };
        return `<div class="splice${has || twin ? " own" : ""}"><img src="${icon(t, look)}" alt=""><b>${graft.name}</b><small>${TOWERS[t].name}${has ? ` · <i>mutation ${full ? "II" : "I"}</i>` : twin ? " · <i>second genome</i>" : ""}</small><span>${text}</span>${price ? `<button class="act" data-splice="${t}"${canSplice(run, t, genome) ? "" : " disabled"}>${STEPS[step!]} · ${price} ${GENOMES[genome].name}</button>` : `<strong>${full ? "Max level" : "Active"}</strong>`}</div>`;
      }).join("")}</div><p class="dim">${why}</p></section></div>
    <button class="go" data-a="leave">Leave camp</button>`;
}

function resultHtml(run: Run) {
  const won = run.phase === "won";
  const { missions } = ACTS[0];
  /** Runs from before the later acts are shorter. */
  const acts = ACTS.map((a, i) => ({ name: a.name, log: run.log.slice(i * missions.length, (i + 1) * missions.length) })).filter((a) => a.log.length);
  return `<h1>${won ? "Victory" : "Defeat"}</h1><p class="lead">${won ? `You defeated the ${bossOf(Math.ceil(run.log.length / missions.length))} and completed the run.` : `Core destroyed in ${run.log.at(-1)?.name ?? "Landfall"}.`}</p>
    <button class="go" data-a="start">New run</button>
    <table class="panel log"><tr><th>Mission</th><th>Killed</th><th>Ore mined</th><th>Core</th></tr>${acts.map((a) => `${acts.length > 1 ? `<tr class="act-row"><th colspan="4">${a.name}</th></tr>` : ""}${a.log.map((l) => `<tr><td>${l.name}</td><td>${l.kills}</td><td>${l.mined}</td><td>${l.core}</td></tr>`).join("")}`).join("")}</table>
    <section class="panel note"><h3>Alien mutations</h3>${swarmList(run.swarm)}</section>`;
}

/** Everything outside a mission: title, act map, rewards, camp and result. Pictures the run, never changes it. */
export class Screens {
  private root: HTMLElement;
  private genome?: Genome;
  private screen: Screen = "title";
  private run?: Run;
  private sure = false;
  /** How far the player has looked through what a mission brought. */
  private step = 0;

  constructor(host: HTMLElement, actions: ScreenActions, private icon: Icon) {
    this.root = host.appendChild(Object.assign(document.createElement("main"), { className: "screen", hidden: true }));
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
      if (!b || b.disabled) return;
      const { a, choose, relic, splice, genome } = b.dataset;
      if (choose) return actions.choose(Number(choose));
      if (relic) return actions.relic(relic as RelicKind);
      if (splice) return actions.splice(splice as TowerKind, this.genome!);
      if (genome) {
        this.genome = genome as Genome;
        return this.draw();
      }
      if (a === "start") {
        // An open run is only given up on a second press.
        const open = this.run && this.run.phase !== "won" && this.run.phase !== "lost";
        if (open && !this.sure) {
          this.sure = true;
          return this.draw();
        }
        return actions.start();
      }
      if (a === "step") {
        this.step++;
        this.root.scrollTop = 0;
        return this.draw();
      }
      if (a === "resume" || a === "repair" || a === "leave" || a === "title") actions[a]();
    });
  }

  show(screen: Screen, run?: Run) {
    if (screen !== this.screen || run?.column !== this.run?.column || run?.act !== this.run?.act) this.root.scrollTop = 0;
    if (run?.phase !== this.run?.phase || run?.column !== this.run?.column || run?.act !== this.run?.act) this.step = 0;
    this.screen = screen;
    this.run = run;
    this.sure = false;
    this.root.hidden = false;
    this.draw();
  }

  hide() {
    this.root.hidden = true;
  }

  get open() {
    return !this.root.hidden;
  }

  private draw() {
    const { run } = this;
    this.root.className = `screen${this.screen === "title" ? " title" : ""}`;
    if (this.screen === "title" || !run) {
      const open = run && run.phase !== "won" && run.phase !== "lost";
      this.root.innerHTML = `<div class="name"><p>Ion Bastion 2</p><h1>Xeno</h1><p class="pitch">Defend the core against aliens that adapt to your damage.</p>
        ${open ? `<button class="go" data-a="resume">Continue run</button>` : ""}
        <button class="go${open ? " plain" : ""}" data-a="start">${open ? (this.sure ? "Abandon current run?" : "New run") : "Start run"}</button></div>`;
      return;
    }
    if (!this.genome) this.genome = "chitin";
    if (run.phase === "camp" && !run.campUsed && !run.genomes[this.genome]) this.genome = GENOME_KINDS.find((g) => run.genomes[g]) ?? this.genome;
    const body =
      run.phase === "map"
        ? `${track(run)}<div class="stops">${actOf(run.seed, run.act)[run.column].map((s, i) => stopCard(run, s, i, this.icon)).join("")}</div>`
        : run.phase === "reward" || run.phase === "act"
          ? rewardHtml(run, this.step, this.icon)
          : run.phase === "camp"
            ? campHtml(run, this.genome, this.icon)
            : resultHtml(run);
    this.root.innerHTML = `${status(run, this.icon)}<div class="page">${body}</div>`;
  }
}
