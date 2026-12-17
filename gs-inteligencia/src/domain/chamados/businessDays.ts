/** Datas sempre como 'AAAA-MM-DD' (sem fuso) para evitar erro de dia por timezone. */
export type IsoDate = string;

export function toIsoDate(d: Date): IsoDate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromIsoDate(iso: IsoDate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatBr(iso: IsoDate): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** Feriados nacionais (Lei 662/1949, 6.802/1980, 14.759/2023) + Sexta-feira Santa. */
export function nationalHolidays(year: number): IsoDate[] {
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map(
    (md) => `${year}-${md}`,
  );
  const pascoa = easterSunday(year);
  const sextaSanta = new Date(pascoa.getFullYear(), pascoa.getMonth(), pascoa.getDate() - 2);
  return [...fixos, toIsoDate(sextaSanta)];
}

export function isBusinessDay(date: Date, holidays: Set<IsoDate>): boolean {
  const dow = date.getDay();
  return dow !== 0 && dow !== 6 && !holidays.has(toIsoDate(date));
}

/** Soma N dias úteis a partir do dia seguinte à data de entrada. */
export function addBusinessDays(start: IsoDate, dias: number, extras: IsoDate[] = []): IsoDate {
  if (!Number.isInteger(dias) || dias < 0) throw new Error('Quantidade de dias úteis inválida');
  const atual = fromIsoDate(start);
  const anos = new Set<number>();
  const holidays = new Set<IsoDate>(extras);
  const garantirAno = (y: number) => {
    if (!anos.has(y)) {
      anos.add(y);
      nationalHolidays(y).forEach((h) => holidays.add(h));
    }
  };
  let restantes = dias;
  while (restantes > 0) {
    atual.setDate(atual.getDate() + 1);
    garantirAno(atual.getFullYear());
    if (isBusinessDay(atual, holidays)) restantes--;
  }
  return toIsoDate(atual);
}
