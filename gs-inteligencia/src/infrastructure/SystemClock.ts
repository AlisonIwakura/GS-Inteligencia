import type { Clock } from '../application/ports';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export class FixedClock implements Clock {
  constructor(private atual: Date) {}
  now(): Date {
    return new Date(this.atual);
  }
  set(d: Date) {
    this.atual = d;
  }
  advanceMinutes(min: number) {
    this.atual = new Date(this.atual.getTime() + min * 60_000);
  }
}
