import type { ChipStatus, TipoBusca } from '../../domain/chips/ChipStatus';
import type { StatusChip } from '../../domain/sms/SmsPolicy';

/**
 * Leitura pura da grade "SIM Search" do portal Eseye Infinity (CA-11/CA-11b).
 * Colunas confirmadas em 15/12/2026: ICCID, Last IMSI, MCC - MNC, Presentation MSISDN, SIM Status,
 * Package ID, APN, Total usage (Month), Suspended, Last Connected, Last Data Start, Last Data Stop.
 * As colunas são identificadas pelo NOME; ordem e colunas extras não importam.
 */
const COLUNAS = {
  iccid: /^iccid$/i,
  imsi: /^(last\s*)?imsi$/i,
  mccMnc: /^mcc\s*-\s*mnc$/i,
  msisdn: /msisdn$/i,
  status: /^(sim\s*)?(status|state)$/i,
  packageId: /^package\s*id$/i,
  suspended: /^suspended$/i,
  lastConnected: /^last\s*connected$/i,
  lastDataStart: /^last\s*data\s*start$/i,
  lastDataStop: /^last\s*data\s*stop$/i,
} as const;

/** Texto de acessibilidade que o Clarity datagrid acrescenta em cada cabeçalho. */
const SUFIXO_A11Y = /use left or right key to resize the column/gi;

const limpar = (s: string | undefined) => (s ?? '').replace(SUFIXO_A11Y, '').replace(/\s+/g, ' ').trim();

export function normalizarStatus(bruto: string): StatusChip {
  const s = limpar(bruto).toLowerCase();
  if (/\binactive\b/.test(s)) return 'Unknown';
  if (/\bactive\b/.test(s)) return 'Active';
  if (/\bavailable\b/.test(s)) return 'Available';
  return 'Unknown';
}

/** "2018-06-22-22:06:11" (UTC, a confirmar) → ISO. Outro formato volta como veio. */
export function dataDoPortal(bruto: string | undefined): string | undefined {
  const v = limpar(bruto);
  if (!v) return undefined;
  const m = /^(\d{4}-\d{2}-\d{2})[-T ](\d{2}:\d{2}:\d{2})$/.exec(v);
  return m ? new Date(`${m[1]}T${m[2]}Z`).toISOString() : v;
}

const suspensoSim = (v: string | undefined) => /^(yes|y|true|sim|suspended)$/i.test(limpar(v));

export function lerLinha(cabecalhos: string[], celulas: string[], consultadoEm: string): ChipStatus {
  const cab = cabecalhos.map(limpar);
  const valor = (campo: keyof typeof COLUNAS) => {
    const i = cab.findIndex((c) => COLUNAS[campo].test(c));
    const v = i >= 0 ? limpar(celulas[i]) : '';
    return v && v !== '-' && v !== '—' ? v : undefined;
  };
  const chip: ChipStatus = {
    iccid: valor('iccid'),
    imsi: valor('imsi'),
    mccMnc: valor('mccMnc'),
    msisdn: valor('msisdn'),
    status: normalizarStatus(valor('status') ?? ''),
    packageId: valor('packageId'),
    suspenso: suspensoSim(valor('suspended')),
    lastConnected: dataDoPortal(valor('lastConnected')),
    lastDataStart: dataDoPortal(valor('lastDataStart')),
    lastDataStop: dataDoPortal(valor('lastDataStop')),
    fonte: 'eseye',
    consultadoEm,
  };
  // Remove campos vazios para manter o objeto limpo
  for (const k of Object.keys(chip) as (keyof ChipStatus)[]) if (chip[k] === undefined) delete chip[k];
  return chip;
}

/**
 * ICCID: vale a linha com ICCID igual ao buscado.
 * IMEI/ID: a grade não tem coluna IMEI, então só uma linha é aceita (várias = filtro não aplicado).
 */
export function escolherLinha(linhas: ChipStatus[], tipo: TipoBusca, valor: string): ChipStatus | null {
  if (tipo === 'ICCID') return linhas.find((l) => l.iccid === valor) ?? null;
  return linhas.length === 1 ? linhas[0] : null;
}
