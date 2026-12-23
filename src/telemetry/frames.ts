/** Times between pictures, summed up without keeping them. */
export class Frames {
  /** Pictures by whole milliseconds; the last place holds everything slower. */
  private counts = new Uint32Array(251);
  private frames = 0;
  private total = 0;
  private worst = 0;
  private aliens = 0;
  private towers = 0;

  add(ms: number, aliens: number, towers: number) {
    // After a second without a picture the page was away, not slow.
    if (ms > 1000) return;
    this.counts[Math.min(this.counts.length - 1, Math.round(ms))]++;
    this.frames++;
    this.total += ms;
    this.worst = Math.max(this.worst, ms);
    this.aliens = Math.max(this.aliens, aliens);
    this.towers = Math.max(this.towers, towers);
  }

  /** The summary, after which counting starts over; nothing when there was too little to judge. */
  take() {
    const { frames, total, worst, aliens, towers, counts } = this;
    let p95 = 0;
    for (let seen = counts[0]; seen < frames * 0.95; ) seen += counts[++p95];
    Object.assign(this, { counts: new Uint32Array(251), frames: 0, total: 0, worst: 0, aliens: 0, towers: 0 });
    return frames < 60 ? undefined : { frames, average: Math.round((total / frames) * 10) / 10, p95, worst: Math.round(worst), aliens, towers };
  }
}
