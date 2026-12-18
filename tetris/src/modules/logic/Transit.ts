// The referee owns time. Packets travel for one second of game time.
// Only the delivery time and size are public. Gaps are drawn on rise.
export const FLIGHT_MS = 1000;
type Packet = { at: number; rows: number };

export class Transit {
  private readonly queue: Packet[] = [];
  now = 0;
  total = 0;

  clone(): Transit {
    const copy = new Transit();
    copy.now = this.now;
    copy.total = this.total;
    copy.queue.push(...this.queue.map((p) => ({ ...p })));
    return copy;
  }

  get next(): Readonly<Packet> | undefined {
    return this.queue[0];
  }
  get packets(): readonly Readonly<Packet>[] {
    return this.queue;
  }

  send(rows: number): void {
    const at = this.now + FLIGHT_MS;
    const last = this.queue.at(-1);
    if (last?.at === at) last.rows += rows;
    else this.queue.push({ at, rows });
    this.total += rows;
  }

  due(at: number): number {
    let rows = 0;
    for (const p of this.queue) {
      if (p.at > at) break;
      rows += p.rows;
    }
    return rows;
  }

  advance(now: number): number {
    if (now < this.now) throw new RangeError('Live match time cannot run backwards');
    this.now = now;
    let rows = 0;
    while (this.next && this.next.at <= now) rows += this.queue.shift()!.rows;
    this.total -= rows;
    return rows;
  }
}
