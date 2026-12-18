// The study uses independent xorshift32 streams. A hold or burst must not
// change which gaps and pieces two players on the same seed will receive.
export class Random {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0 || 1;
  }

  clone(): Random {
    return new Random(this.state);
  }

  next(): number {
    let s = this.state;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.state = s >>> 0;
    return this.state / 4294967296;
  }
}

export function newSeed(): number {
  return Math.floor(Math.random() * 4294967296);
}
