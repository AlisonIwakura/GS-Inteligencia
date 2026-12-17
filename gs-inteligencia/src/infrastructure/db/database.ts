import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type Db = Database.Database;

const MIGRATIONS: string[] = [
  // 001 — esquema inicial
  `
  CREATE TABLE chamados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    protocolo TEXT NOT NULL UNIQUE,
    empresa TEXT NOT NULL,
    data_entrada TEXT NOT NULL,
    prazo_dias_uteis INTEGER NOT NULL,
    prazo_analise TEXT NOT NULL,
    observacoes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'em_analise',
    criado_por TEXT NOT NULL,
    criado_em TEXT NOT NULL
  );
  CREATE TABLE chamado_iscas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chamado_id INTEGER NOT NULL REFERENCES chamados(id) ON DELETE CASCADE,
    ordem INTEGER NOT NULL,
    device_id TEXT NOT NULL,
    identificado INTEGER NOT NULL,
    modelo TEXT,
    fabricante TEXT,
    plataforma TEXT
  );
  CREATE INDEX idx_chamado_iscas_chamado ON chamado_iscas(chamado_id);
  CREATE INDEX idx_chamado_iscas_device ON chamado_iscas(device_id);
  CREATE TABLE protocolo_seq (
    ano INTEGER PRIMARY KEY,
    ultimo INTEGER NOT NULL
  );
  CREATE TABLE sms_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chip_chave TEXT NOT NULL,
    imei TEXT,
    iccid TEXT,
    comando TEXT NOT NULL,
    acao TEXT NOT NULL,
    justificativa TEXT NOT NULL,
    usuario TEXT NOT NULL,
    gateway TEXT NOT NULL,
    referencia TEXT NOT NULL,
    simulado INTEGER NOT NULL,
    enviado_em TEXT NOT NULL
  );
  CREATE INDEX idx_sms_logs_chip ON sms_logs(chip_chave, enviado_em);
  CREATE INDEX idx_sms_logs_data ON sms_logs(enviado_em);
  CREATE TABLE documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT NOT NULL,
    categoria TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    arquivo_nome TEXT NOT NULL,
    arquivo_caminho TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    tamanho_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL UNIQUE,
    versao INTEGER NOT NULL,
    enviado_por TEXT NOT NULL,
    criado_em TEXT NOT NULL
  );
  CREATE INDEX idx_documentos_categoria ON documentos(categoria);
  `,
];

export function openDatabase(arquivo: string): Db {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(arquivo)), { recursive: true });
  const db = new Database(arquivo);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

export function migrate(db: Db): void {
  const versao = db.pragma('user_version', { simple: true }) as number;
  for (let i = versao; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}
