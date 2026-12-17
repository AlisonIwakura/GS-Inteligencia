export const CATEGORIAS_DOCUMENTO = [
  'Treinamento',
  'Plataforma',
  'Dispositivos',
  'Instrução operacional',
  'Modelos',
] as const;
export type CategoriaDocumento = (typeof CATEGORIAS_DOCUMENTO)[number];

export const MIME_PERMITIDOS: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
};

export const TAMANHO_MAXIMO_BYTES = 30 * 1024 * 1024;

export interface Documento {
  id?: number;
  titulo: string;
  categoria: CategoriaDocumento;
  descricao: string;
  arquivoNome: string;
  arquivoCaminho: string;
  mimeType: string;
  tamanhoBytes: number;
  sha256: string;
  versao: number;
  enviadoPor: string;
  criadoEm: string;
}

export function isCategoria(v: string): v is CategoriaDocumento {
  return (CATEGORIAS_DOCUMENTO as readonly string[]).includes(v);
}

export function tipoArquivo(mime: string): string {
  return MIME_PERMITIDOS[mime] ?? 'ARQUIVO';
}

export function formatarTamanho(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
