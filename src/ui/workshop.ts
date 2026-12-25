import { ACTS } from "../content/act";
import { GENOMES, GENOME_KINDS, HYBRIDS, second } from "../content/genomes";
import { PARTS, SLOTS, partsFor, slotName } from "../content/parts";
import { modsOf } from "../content/relics";
import { towersOf } from "../content/builders";
import { TOWERS } from "../content/towers";
import { type Run, type Step, actOf, billOf, buyPart, canSplice, fitPart, owns, partPrice, splice, spliceBill, splicePrice, stepOf } from "../run/run";
import { buildPrice, towerStats } from "../sim/combat";
import { fitOf } from "../sim/fit";
import { type Genes, genesOf, graftsOf, pierceOf } from "../sim/mutation";
import type { Genome, PartId, Slot, TowerKind } from "../sim/types";
import { genomeBadge, genomeSign } from "./genome";
import type { ShopHint } from "./guide";
import { change, graftShort, graftText, partEffects, partText, resistText, roman, shopRows, targetText } from "./facts";

export type Place = Slot | "genome";
/** What the player looks at in the workshop. */
export interface Bench {
  tower: TowerKind;
  place: Place;
  /** The option being tried on, not bought yet. */
  pick?: PartId | Genome;
  level: number;
  /** It opened by itself, on the way to the next mission. */
  auto?: boolean;
  /** The first visit: hints lead through it. */
  guide?: boolean;
  /** Whether the player has chosen a tower or an option since it opened. */
  looked?: boolean;
}
/** The genome comes first: nothing else changes a tower as much. */
const PLACES: Place[] = ["genome", ...SLOTS];

const isGenome = (pick: Bench["pick"]): pick is Genome => !!pick && pick in GENOMES;
const plenty = (run: Run): Run => ({ ...run, genomes: { chitin: 99, spore: 99, synapse: 99 } });

/** The run as it would be with the option the player tries on, whether it can be paid or not. */
export function tryOn(run: Run, { tower, pick }: Bench): Run {
  if (!pick) return run;
  if (isGenome(pick)) return splice(plenty(run), tower, pick);
  if (run.parts?.[tower]?.includes(pick)) return run;
  return owns(run, tower, pick) ? fitPart(run, tower, pick) : buyPart(plenty(run), tower, pick);
}

/** Whether there is a part or mutation the player could pay for now. */
export const canSpend = (run: Run) =>
  towersOf(run).some((t) => PLACES.some((p) => offers(run, t, p)));

/** Whether something new for this place could be paid for now. */
const offers = (run: Run, tower: TowerKind, place: Place) =>
  place === "genome"
    ? GENOME_KINDS.some((g) => canSplice(run, tower, g) && stepOf(run, tower, g) !== "replace" && stepOf(run, tower, g) !== "swap")
    : !!billOf(run, tower) && partsFor(tower, place).some((p) => !owns(run, tower, p));

/** Starts at the first tower that could get a genome, then at the first that could get a part. */
export function openBench(run: Run): Bench {
  for (const place of PLACES) for (const tower of towersOf(run)) if (offers(run, tower, place)) return { tower, place, level: 1 };
  return { tower: towersOf(run)[0], place: "genome", level: 1 };
}

/** Whether the workshop opens by itself: on the way to a mission, when the player has just come to the map and can pay for something. */
export const opensShop = (from: Run | undefined, to: Run) =>
  !!from && from.seed === to.seed && to.phase === "map" && (from.phase !== "map" || from.column !== to.column) && actOf(to)[to.column].some((s) => s.kind === "mission") && canSpend(to);

/** Whether the player could pay for what is tried on, or has it already. */
export const affordable = (run: Run, { tower, pick }: Pick<Bench, "tower" | "pick">) => !!pick && (isGenome(pick) ? canSplice(run, tower, pick) : owns(run, tower, pick) || !!billOf(run, tower));

/** What the large model shows: the tower with the option on it, and which piece of it is new. */
export function exhibitOf(run: Run, bench: Bench): { kind: TowerKind; level: number; genes: Genes; fresh?: PartId | "genome" | "twin" } {
  const { tower, pick, level } = bench;
  const genes = genesOf(tryOn(run, bench), tower);
  const was = genesOf(run, tower);
  const fresh = isGenome(pick) ? (genes.twin !== was.twin ? "twin" : "genome") : pick;
  return { kind: tower, level, genes, ...(fresh && { fresh }) };
}

const topOf = (run: Run) => ACTS[run.act - 1].maxLevel;

/** Values and effects of a tower type as the run would bring it into the next mission. */
function valuesOf(run: Run, tower: TowerKind, level: number) {
  const mission = { hybrids: run.hybrids, potent: run.potent, twins: run.twins, parts: run.parts, mods: modsOf(run.relics) };
  const stats = towerStats(mission, { kind: tower, level });
  const pierce = pierceOf(mission, { kind: tower });
  return {
    rows: shopRows(stats, level === 1 ? buildPrice(mission, tower) : stats.cost),
    effects: [...graftsOf(mission, tower).map(graftText), ...(pierce ? [resistText(pierce)] : []), ...partEffects(fitOf(mission, tower))],
  };
}

function valuesHtml(run: Run, bench: Bench) {
  const now = valuesOf(run, bench.tower, bench.level);
  const next = valuesOf(tryOn(run, bench), bench.tower, bench.level);
  const later = new Map(next.rows);
  const rows = [...now.rows.map(([label, value]) => [label, value, later.get(label) ?? "0"]), ...next.rows.filter(([label]) => !now.rows.some(([l]) => l === label)).map(([label, value]) => [label, "0", value])];
  // What the chosen option says itself is not repeated.
  const said = bench.pick && aboutOf(run, bench);
  const effects = next.effects.filter((t) => t !== said || now.effects.includes(t));
  const gone = now.effects.filter((t) => !next.effects.includes(t));
  const list = [...effects.map((t) => `<li${now.effects.includes(t) ? "" : ' class="better"'}>${t}</li>`), ...gone.map((t) => `<li class="gone">${t}</li>`)];
  return `${list.length ? `<ul class="effects">${list.join("")}</ul>` : ""}<ul class="rows">${rows
    .map(([label, from, to]) => {
      const turn = change(label, from, to);
      return `<li><span>${label}</span><b>${from}</b>${turn ? `<em class="${turn}">${to}</em>` : ""}</li>`;
    })
    .join("")}</ul>`;
}

const STEPS: Record<Step, string> = { mutate: "Mutate", replace: "Replace", upgrade: "Upgrade to II", add: "Add", swap: "Replace second" };

/** What stands in a slot. */
function inside(run: Run, tower: TowerKind, place: Place) {
  if (place !== "genome") {
    const part = run.parts?.[tower]?.find((p) => PARTS[p].slot === place);
    return part && PARTS[part].name;
  }
  const { genome, second, twin } = genesOf(run, tower);
  return genome && `${GENOMES[genome].name}${second ? " II" : ""}${twin ? ` + ${GENOMES[twin].name}` : ""}`;
}

/** The parts of the open slot. */
function optionsHtml(run: Run, { tower, place, pick }: Bench) {
  if (place === "genome") return "";
  return `<div class="options">${partsFor(tower, place)
    .map((id) => {
      const on = !!run.parts?.[tower]?.includes(id);
      const state = on ? "Installed" : owns(run, tower, id) ? "Owned" : "";
      return `<button class="option${id === pick ? " picked" : ""}${on ? " fitted" : ""}" data-pick="${id}" aria-pressed="${id === pick}"><b>${PARTS[id].name}</b><small>${state}</small><span>${partText(id)}</span></button>`;
    })
    .join("")}</div>`;
}

/** The three genomes, always in sight above the parts: what each would make of this tower. */
function genesHtml(run: Run, { tower, pick }: Bench, hinted: boolean) {
  const { genome, second: full, twin } = genesOf(run, tower);
  return `<section class="genes${genome ? " grown" : ""}"${genome ? ` style="--g:${GENOMES[genome].color}"` : ""}><header><h3>Genome</h3><b>${inside(run, tower, "genome") ?? "None yet"}</b></header>
    <div role="group" aria-label="Genome">${GENOME_KINDS.map((g) => {
      const first = g === genome;
      const on = first || g === twin;
      const graft = HYBRIDS[tower][g];
      return `<button class="gene${g === pick ? " picked" : ""}${on ? " fitted" : canSplice(run, tower, g) ? ` can${hinted ? " hinted" : ""}` : ""}" data-pick="${g}" aria-pressed="${g === pick}" style="--g:${GENOMES[g].color}">${genomeSign(g)}<b>${GENOMES[g].name}</b><small>${graftShort(first && full ? second(graft) : graft)}</small></button>`;
    }).join("")}</div></section>`;
}

/** Whether nothing was bought in this run yet. */
export const untouched = (run: Run) => !Object.keys(run.owned ?? {}).length && !Object.keys(run.hybrids).length;

/** What the option does, for screens too small to say it on every one of them. */
function aboutOf(run: Run, { tower, place, pick, auto }: Bench) {
  if (!pick && place === "genome" && !run.hybrids[tower]) {
    const pierce = resistText(pierceOf({ hybrids: { [tower]: GENOME_KINDS[0] }, mods: modsOf(run.relics) }, { kind: tower }));
    return `Any genome adds an effect and ${pierce[0].toLowerCase()}${pierce.slice(1)}.${auto && untouched(run) ? " Genomes also pay for parts." : ""}`;
  }
  if (!pick) return place === "genome" ? "Tap a genome to try it on." : "Tap a part to try it on.";
  if (!isGenome(pick)) return partText(pick);
  const graft = HYBRIDS[tower][pick];
  return graftText(run.hybrids[tower] === pick && run.potent?.includes(tower) ? second(graft) : graft);
}

const billText = (bill: Partial<Record<Genome, number>>) => GENOME_KINDS.filter((g) => bill[g]).map((g) => `${bill[g]} ${GENOMES[g].name}`).join(" + ");

/** The genomes of a tower on its picture. */
function badges(run: Run, tower: TowerKind) {
  const { genome, twin } = genesOf(run, tower);
  return genome ? `<span class="badges">${genomeBadge(genome)}${twin ? genomeBadge(twin) : ""}</span>` : "";
}

/** The one button that acts, and why it may not. */
function actHtml(run: Run, { tower, place, pick }: Bench, hinted: boolean) {
  const button = (text: string, off = false, plain = false) => {
    const gene = isGenome(pick) && !off;
    return `<button class="go${plain ? " plain" : ""}${gene ? " mutate" : ""}${hinted ? " hinted" : ""}" data-a="install"${gene ? ` style="--g:${GENOMES[pick].color}"` : ""}${off ? " disabled" : ""}>${gene ? genomeSign(pick) : ""}${text}</button>`;
  };
  if (!pick) return button(place === "genome" ? "Choose a genome" : "Choose a part", true, true);
  if (isGenome(pick)) {
    const step = stepOf(run, tower, pick);
    const price = splicePrice(run, tower, pick);
    if (!step) return button(run.potent?.includes(tower) || run.twins?.[tower] === pick ? "Max level" : "Level II from Act II on", true, true);
    const bill = spliceBill(run, tower, pick);
    return bill ? button(`${STEPS[step]} · ${billText(bill)}`) : button(price === 1 ? `Needs 1 ${GENOMES[pick].name}` : `Needs ${price} genomes, at least 1 ${GENOMES[pick].name}`, true);
  }
  if (run.parts?.[tower]?.includes(pick)) return button("Remove", false, true);
  if (owns(run, tower, pick)) return button("Install · owned");
  const bill = billOf(run, tower);
  const price = partPrice(run, tower);
  return bill ? button(`Install · ${billText(bill)}`) : button(`Needs ${price} genome${price > 1 ? "s" : ""}`, true);
}

export function workshopHtml(run: Run, bench: Bench, icon: (kind: TowerKind) => string, genomes: string, hint?: ShopHint) {
  const at = (place: ShopHint["at"]) => (hint?.at === place ? " hinted" : "");
  const { tower, place, level } = bench;
  const def = TOWERS[tower];
  const name = graftsOf(run, tower)[0]?.name ?? def.name;
  const own = genesOf(run, tower).genome;
  return `<div class="panel strip"><b class="game">Workshop</b><span class="genomes">${genomes}</span><button class="${bench.auto && !canSpend(run) ? "done" : ""}${at("close")}" data-a="close-shop">${bench.auto ? "Continue" : "Back"}</button></div>
  <div class="shop${hint ? " guided" : ""}">
    <nav class="panel racks${at("racks")}" aria-label="Towers">${towersOf(run).map((t) => `<button data-rack="${t}" class="${t === tower ? "on" : ""}" aria-pressed="${t === tower}" title="${TOWERS[t].name}"><img src="${icon(t)}" alt=""><span>${TOWERS[t].name}</span>${badges(run, t)}<i>${SLOTS.map((p) => `<u class="${inside(run, t, p) ? "on" : ""}"></u>`).join("")}</i></button>`).join("")}</nav>
    ${hint ? `<p class="panel lesson" role="status">${hint.step ? `<b>${hint.step}/3</b>` : ""}<span>${hint.text}</span></p>` : ""}
    <section class="stand"><div class="turntable" data-turn></div>
      <header><h1${own ? ` style="color:${GENOMES[own].color}"` : ""}>${name}</h1><p>${def.type ? `<span class="type ${def.type}">${def.type} damage</span> · ` : ""}${targetText(def)}</p></header>
      <div class="seg3 grades" role="group" aria-label="Level">${Array.from({ length: topOf(run) }, (_, i) => `<button data-grade="${i + 1}" class="${level === i + 1 ? "on" : ""}" aria-pressed="${level === i + 1}">${i ? "" : "<span>Level</span> "}${roman(i + 1)}</button>`).join("")}</div>
    </section>
    <section class="panel outfit">
      ${genesHtml(run, bench, !!at("genes"))}
      <div class="slots${at("slots")}" role="group" aria-label="Slots">${SLOTS.map((p) => {
        const has = inside(run, tower, p);
        return `<button data-place="${p}" class="${p === place ? "on" : ""}${has ? " full" : ""}" aria-pressed="${p === place}"><small>${slotName(tower, p)}</small><b>${has ?? "Empty"}</b></button>`;
      }).join("")}</div>
      <div class="details">${optionsHtml(run, bench)}<p class="about${place === "genome" ? " of-genome" : ""}">${aboutOf(run, bench)}</p>${valuesHtml(run, bench)}</div>
      ${actHtml(run, bench, !!at("go"))}
      <p class="dim all">Applies to all ${def.name === "Flak" ? "Flak towers" : `${def.name}s`} for the rest of the run.</p>
    </section>
  </div>`;
}
