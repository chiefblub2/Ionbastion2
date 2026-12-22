import { RUN } from "../content/act";
import { ALIENS } from "../content/aliens";
import { GENOMES, GENOME_KINDS, HYBRIDS } from "../content/genomes";
import { ACTS } from "../content/missions";
import { MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { RELICS } from "../content/relics";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { type Run, type Stop, actOf, canRepair, canSplice, forecast } from "../run/run";
import type { AlienKind, GameMap, Genome, RelicKind, Swarm, TowerKind } from "../sim/types";
import { alienTraits, graftText, mutationText, roman } from "./facts";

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
type Icon = (kind: TowerKind, genome?: Genome) => string;

/** The path as a small drawing. */
function sketch(map: GameMap) {
  const line = map.path.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(" ");
  const dots = map.deposits.map((d) => `<circle class="${d.kind}" cx="${d.x + 0.5}" cy="${d.y + 0.5}" r=".36"/>`).join("");
  const nest = map.path[0];
  const core = map.path.at(-1)!;
  return `<svg class="sketch ${map.biome ?? "colony"}" viewBox="0 0 ${map.width} ${map.height}" aria-hidden="true"><polyline points="${line}"/>${dots}<circle class="nest" cx="${nest.x + 0.5}" cy="${nest.y + 0.5}" r=".75"/><circle class="core" cx="${core.x + 0.5}" cy="${core.y + 0.5}" r=".75"/></svg>`;
}

/** Mutations of a swarm; those that rise against `before` are marked. */
function swarmList(swarm: Swarm, before: Swarm) {
  const kinds = MUTATION_KINDS.filter((k) => swarm[k]);
  if (!kinds.length) return `<p class="dim">Not mutated yet</p>`;
  return `<ul class="swarm">${kinds
    .map((k) => {
      const up = swarm[k]! > (before[k] ?? 0);
      return `<li${up ? ' class="up"' : ""}><b>${MUTATIONS[k].name} ${roman(swarm[k]!)}${up ? " <em>new</em>" : ""}</b><span>${mutationText(k, swarm[k]!)}</span></li>`;
    })
    .join("")}</ul>`;
}

const chip = (g: Genome, n: number) => `<span class="genome" style="--g:${GENOMES[g].color}" title="${GENOMES[g].role}">${n} ${GENOMES[g].name}</span>`;

function status(run: Run, icon: Icon) {
  const hybrids = Object.entries(run.hybrids) as [TowerKind, Genome][];
  return `<div class="panel strip">
    <span class="core">Core <b>${run.core}/${run.maxCore}</b></span>
    <span class="xenite">Xenite <b>${run.xenite}</b></span>
    <span class="genomes">${GENOME_KINDS.map((g) => chip(g, run.genomes[g])).join("")}</span>
    ${hybrids.length ? `<span class="hybrids">${hybrids.map(([t, g]) => `<img src="${icon(t, g)}" alt="${HYBRIDS[t][g].name}" title="${HYBRIDS[t][g].name}: ${graftText(HYBRIDS[t][g])}">`).join("")}</span>` : ""}
    ${run.relics.length ? `<span class="relics">${run.relics.map((r) => `<i title="${RELICS[r].text}">${RELICS[r].name}</i>`).join("")}</span>` : ""}
    <button data-a="title">Menu</button></div>`;
}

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

function stopCard(run: Run, stop: Stop, lane: number) {
  if (stop.kind === "camp") return `<article class="panel stop"><h2>Camp</h2><p>Repair the core by ${RUN.repair}, or use the Splice Lab to turn towers into hybrids. ${run.relics.includes("crew") ? "Your Field Crew does both." : "One of the two."}</p><button class="go" data-choose="${lane}">Enter camp</button></article>`;
  const { waves } = ACTS[run.act - 1].missions[stop.stage];
  const kinds = [...new Set(waves.flat().map((g) => g.alien))] as AlienKind[];
  return `<article class="panel stop${stop.elite ? " elite" : ""}">
    <header><div><h2>${stop.map.name}</h2><p>${stop.elite ? `Elite: aliens have ${Math.round((RUN.elite.toughness - 1) * 100)}% more health. Brings ${RUN.elite.xenite} more Xenite and double genomes.` : isBoss(run, stop) ? ACTS[run.act - 1].boss : `${waves.length} waves`}</p></div>${sketch(stop.map)}</header>
    <div class="stop-body"><section><h3>The swarm here</h3>${swarmList(forecast(run, stop), run.swarm)}</section>
    <section><h3>Aliens</h3><p class="aliens">${kinds.map((k) => `<span class="alien ${k}" title="${alienTraits(ALIENS[k]).join(", ") || "no special traits"}">${ALIENS[k].name}</span>`).join("")}</p></section></div>
    <button class="go" data-choose="${lane}">Deploy</button></article>`;
}

function rewardHtml(run: Run) {
  const last = run.log.at(-1)!;
  const a = run.adapting!;
  const harvest = GENOME_KINDS.filter((g) => run.harvest[g]);
  const next = ACTS[run.act];
  const between = run.phase === "act";
  return `<h1>${between ? "The Matriarch falls" : `${last.name} holds`}</h1><p class="lead">${last.kills} aliens killed, ${last.mined} ore mined${between ? `. ${last.core < run.core ? `Crews bring the core from ${last.core} back to ${run.core}/${run.maxCore}` : `The core stands at ${run.core}/${run.maxCore}`}.` : `, core at ${run.core}/${run.maxCore}.`}</p>
    ${between ? `<section class="panel note next-act"><h3>Act ${roman(run.act + 1)}: ${next.name}</h3><p>The swarm fled into burning ground. Towers on <b>heat vents</b> fire faster, and every tower and drill can now reach <b>level ${roman(next.missions[0].maxLevel!)}</b>. New aliens wait there.</p></section>` : ""}
    <div class="pair"><section class="panel note"><h3>The swarm adapts</h3><p>${MUTATIONS[a].resists![0].toUpperCase()}${MUTATIONS[a].resists!.slice(1)} hurt it most. From the next mission on it grows <b>${MUTATIONS[a].name} ${roman(Math.min(3, (run.swarm[a] ?? 0) + 1))}</b>: ${mutationText(a, Math.min(3, (run.swarm[a] ?? 0) + 1))}.</p></section>
    <section class="panel note"><h3>Harvest</h3><p>${harvest.length ? harvest.map((g) => chip(g, run.harvest[g]!)).join(" ") + " genomes from its mutations." : "No genomes yet: only mutated aliens leave them."}</p></section></div>
    <h3 class="ask">${between ? "Choose a strong relic. It changes a rule for the rest of the run" : "Choose a relic"}</h3>
    <div class="choices${between ? " strong" : ""}">${run.offers.map((r) => `<button class="panel relic" data-relic="${r}"><b>${RELICS[r].name}</b><span>${RELICS[r].text}</span></button>`).join("")}</div>`;
}

function campHtml(run: Run, genome: Genome, icon: Icon) {
  const crew = run.relics.includes("crew");
  const repaired = run.campUsed === "repair" || run.campUsed === "both";
  const why = run.campUsed === "repair" && !crew ? "The camp spent its time on repairs" : run.genomes[genome] < RUN.spliceGenomes ? `Needs ${RUN.spliceGenomes} ${GENOMES[genome].name} genome` : run.xenite < RUN.spliceXenite ? `Needs ${RUN.spliceXenite} Xenite` : "";
  const full = run.core >= run.maxCore;
  return `<h1>Camp</h1><p class="lead">${crew ? "Repair the core and work in the Splice Lab. Your Field Crew has time for both." : "Repair the core or work in the Splice Lab. There is time for one of them."}</p>
    <div class="camp"><section class="panel note"><h3>Repair</h3><p>${repaired ? `Done. The core stands at ${run.core}/${run.maxCore}.` : full ? "The core is intact." : `Core ${run.core}/${run.maxCore} rises to ${Math.min(run.maxCore, run.core + RUN.repair)}.`}</p>
      <button class="act" data-a="repair"${canRepair(run) ? "" : " disabled"}>Repair ${RUN.repair}</button>${run.campUsed === "splice" && !crew ? '<p class="dim">You chose the lab.</p>' : ""}</section>
    <section class="panel lab" style="--g:${GENOMES[genome].color}"><header><h3>Splice Lab</h3><div class="seg3">${GENOME_KINDS.map((g) => `<button data-genome="${g}" class="${g === genome ? "on" : ""}" style="--g:${GENOMES[g].color}">${GENOMES[g].name} <b>${run.genomes[g]}</b></button>`).join("")}</div></header>
      <p>${GENOMES[genome].role}. Hybrids also cut through most of the swarm's resistances. All towers of the type change for the rest of the run.</p>
      <div class="splices">${TOWER_KINDS.map((t) => {
        const own = run.hybrids[t] === genome;
        return `<div class="splice${own ? " own" : ""}"><img src="${icon(t, genome)}" alt=""><b>${HYBRIDS[t][genome].name}</b><small>${TOWERS[t].name}</small><span>${graftText(HYBRIDS[t][genome])}</span>${own ? "<em>Spliced</em>" : `<button class="act" data-splice="${t}"${canSplice(run, t, genome) ? "" : " disabled"}>${run.hybrids[t] ? "Replace" : "Splice"} · ${RUN.spliceXenite} Xenite</button>`}</div>`;
      }).join("")}</div><p class="dim">${why}</p></section></div>
    <button class="go" data-a="leave">Move on</button>`;
}

function resultHtml(run: Run) {
  const won = run.phase === "won";
  const { missions } = ACTS[0];
  /** Old runs that ended with the first act are shorter. */
  const acts = ACTS.map((a, i) => ({ name: a.name, log: run.log.slice(i * missions.length, (i + 1) * missions.length) })).filter((a) => a.log.length);
  return `<h1>${won ? "The hive is broken" : "The core is lost"}</h1><p class="lead">${won ? run.log.length > missions.length ? "The Tyrant's fire is out. The rifts cool, and the colony breathes again." : "The Matriarch is dead and the colony breathes again." : `Your run ends at ${run.log.at(-1)?.name ?? "Landfall"}.`}</p>
    <table class="panel log"><tr><th>Mission</th><th>Killed</th><th>Ore mined</th><th>Core</th></tr>${acts.map((a) => `${acts.length > 1 ? `<tr class="act-row"><th colspan="4">${a.name}</th></tr>` : ""}${a.log.map((l) => `<tr><td>${l.name}</td><td>${l.kills}</td><td>${l.mined}</td><td>${l.core}</td></tr>`).join("")}`).join("")}</table>
    <section class="panel note"><h3>The swarm you bred</h3>${swarmList(run.swarm, run.swarm)}</section>
    <button class="go" data-a="start">New run</button>`;
}

/** Everything outside a mission: title, act map, rewards, camp and result. Pictures the run, never changes it. */
export class Screens {
  private root: HTMLElement;
  private genome?: Genome;
  private screen: Screen = "title";
  private run?: Run;
  private sure = false;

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
      if (a === "resume" || a === "repair" || a === "leave" || a === "title") actions[a]();
    });
  }

  show(screen: Screen, run?: Run) {
    if (screen !== this.screen || run?.column !== this.run?.column || run?.act !== this.run?.act) this.root.scrollTop = 0;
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
      this.root.innerHTML = `<div class="name"><p>Ion Bastion 2</p><h1>Xeno</h1><p class="pitch">The swarm learns from every shot. Harvest what it becomes.</p>
        ${open ? `<button class="go" data-a="resume">Continue run</button>` : ""}
        <button class="go${open ? " plain" : ""}" data-a="start">${open ? (this.sure ? "Give up the open run?" : "New run") : "Start run"}</button></div>`;
      return;
    }
    if (!this.genome) this.genome = "chitin";
    if (run.phase === "camp" && !run.campUsed && !run.genomes[this.genome]) this.genome = GENOME_KINDS.find((g) => run.genomes[g]) ?? this.genome;
    const body =
      run.phase === "map"
        ? `${track(run)}<div class="stops">${actOf(run.seed, run.act)[run.column].map((s, i) => stopCard(run, s, i)).join("")}</div>`
        : run.phase === "reward" || run.phase === "act"
          ? rewardHtml(run)
          : run.phase === "camp"
            ? campHtml(run, this.genome, this.icon)
            : resultHtml(run);
    this.root.innerHTML = `${status(run, this.icon)}<div class="page">${body}</div>`;
  }
}
