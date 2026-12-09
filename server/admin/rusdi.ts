import pg from 'pg';
import { embed } from '../rusdi/ai.ts';
import { vectorLiteral } from '../rusdi/database.ts';
import { snapshot } from '../rusdi/service.ts';
import type { KnowledgeDocument } from '../rusdi/types.ts';
import { isRusdiRuntimeEnabled } from './metrics.ts';

let adminPool: pg.Pool | null = null;

function getAdminRusdiPool(): pg.Pool | null {
  const connectionString =
    process.env.DATABASE_ADMIN_URL ||
    process.env.DATABASE_MIGRATION_URL ||
    process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!adminPool) {
    const isPooledEndpoint = /-pooler\./i.test(connectionString);
    adminPool = new pg.Pool({
      connectionString,
      max: 3,
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
      ...(isPooledEndpoint ? {} : { statement_timeout: 5000 }),
      idleTimeoutMillis: 10000,
    });
  }
  return adminPool;
}

export async function closeAdminRusdiPool() {
  await adminPool?.end();
  adminPool = null;
}

export async function getRusdiAdminStats() {
  const enabled = isRusdiRuntimeEnabled();
  const snapshotMeta = {
    version: snapshot.version,
    documentCount: snapshot.documents.length,
    formCount: snapshot.forms.length,
    totalQuestions: snapshot.forms.reduce((sum, f) => sum + f.questions.length, 0),
  };

  const pool = getAdminRusdiPool();
  if (!pool) {
    return {
      enabled,
      databaseConnected: false,
      databaseMessage: 'DATABASE_URL belum dikonfigurasi. Menampilkan metadata snapshot lokal.',
      snapshot: snapshotMeta,
      feedback: null,
      releases: [],
    };
  }

  try {
    const releasesRes = await pool.query<{
      id: string;
      embedding_model: string;
      embedding_dimensions: number;
      active: boolean;
      published_at: string;
      doc_count: string;
      chunk_count: string;
    }>(`
      SELECT
        r.id,
        r.embedding_model,
        r.embedding_dimensions,
        r.active,
        r.published_at,
        (SELECT COUNT(*) FROM knowledge_documents d WHERE d.release_id = r.id) AS doc_count,
        (SELECT COUNT(*) FROM knowledge_chunks c WHERE c.release_id = r.id) AS chunk_count
      FROM knowledge_releases r
      ORDER BY r.published_at DESC
      LIMIT 10
    `);

    let feedback: {
      total: number;
      helpful: number;
      notHelpful: number;
      helpfulRatePct: number;
      reasons: Record<string, number>;
      weeklyTrend: Array<{ week: string; total: number; helpful: number }>;
    } | null = null;
    let feedbackNotice: string | undefined;

    try {
      const totalsRes = await pool.query<{
        total: string;
        helpful: string;
        not_helpful: string;
      }>(`
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE helpful = true)::text AS helpful,
          COUNT(*) FILTER (WHERE helpful = false)::text AS not_helpful
        FROM rusdi_feedback
      `);

      const reasonsRes = await pool.query<{ reason: string; count: string }>(`
        SELECT COALESCE(reason, 'unspecified') AS reason, COUNT(*)::text AS count
        FROM rusdi_feedback
        WHERE helpful = false
        GROUP BY reason
      `);

      const trendRes = await pool.query<{ week: string; total: string; helpful: string }>(`
        SELECT
          TO_CHAR(DATE_TRUNC('week', created_at), 'YYYY-MM-DD') AS week,
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE helpful = true)::text AS helpful
        FROM rusdi_feedback
        WHERE created_at >= NOW() - INTERVAL '8 weeks'
        GROUP BY DATE_TRUNC('week', created_at)
        ORDER BY DATE_TRUNC('week', created_at) ASC
      `);

      const total = Number(totalsRes.rows[0]?.total || 0);
      const helpful = Number(totalsRes.rows[0]?.helpful || 0);
      const notHelpful = Number(totalsRes.rows[0]?.not_helpful || 0);
      const reasons: Record<string, number> = {
        incorrect: 0,
        unclear: 0,
        missing_source: 0,
        other: 0,
      };
      for (const row of reasonsRes.rows) {
        reasons[row.reason] = Number(row.count);
      }

      feedback = {
        total,
        helpful,
        notHelpful,
        helpfulRatePct: total > 0 ? Math.round((helpful / total) * 100) : 0,
        reasons,
        weeklyTrend: trendRes.rows.map((r) => ({
          week: r.week,
          total: Number(r.total),
          helpful: Number(r.helpful),
        })),
      };
    } catch (fbErr: any) {
      feedbackNotice =
        fbErr?.code === '42501'
          ? 'Peran database saat ini tidak memiliki izin SELECT pada rusdi_feedback. Atur DATABASE_ADMIN_URL dengan peran read-only.'
          : 'Statistik feedback sementara tidak dapat dibaca dari PostgreSQL.';
    }

    return {
      enabled,
      databaseConnected: true,
      databaseMessage: feedbackNotice,
      snapshot: snapshotMeta,
      feedback,
      releases: releasesRes.rows.map((r) => ({
        id: r.id,
        embeddingModel: r.embedding_model,
        embeddingDimensions: r.embedding_dimensions,
        active: r.active,
        publishedAt: r.published_at,
        docCount: Number(r.doc_count),
        chunkCount: Number(r.chunk_count),
      })),
    };
  } catch {
    return {
      enabled,
      databaseConnected: false,
      databaseMessage: 'Tidak dapat terhubung ke PostgreSQL Kinar saat ini. Menampilkan metadata snapshot lokal.',
      snapshot: snapshotMeta,
      feedback: null,
      releases: [],
    };
  }
}

const MAX_CHUNK_CHARS = 1400;
const TARGET_CHUNK_CHARS = 1000;
const CHUNK_OVERLAP_CHARS = 150;

export function chunkKnowledgeDocument(document: KnowledgeDocument): { ordinal: number; content: string }[] {
  const header = `${document.title}\n`;
  const full = `${header}${document.answer}`;
  if (full.length <= MAX_CHUNK_CHARS) return [{ ordinal: 0, content: full }];

  const paragraphs = document.answer.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) chunks.push(`${header}${trimmed}`);
  };

  for (const para of paragraphs) {
    if (current && current.length + para.length + 2 > TARGET_CHUNK_CHARS) {
      flush();
      const tail = current.slice(-CHUNK_OVERLAP_CHARS).trim();
      current = tail ? `${tail}\n\n${para}` : para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }

    while (current.length > MAX_CHUNK_CHARS) {
      const splitAt = current.lastIndexOf(' ', TARGET_CHUNK_CHARS);
      const cut = splitAt > TARGET_CHUNK_CHARS / 2 ? splitAt : TARGET_CHUNK_CHARS;
      chunks.push(`${header}${current.slice(0, cut).trim()}`);
      current = current.slice(Math.max(0, cut - CHUNK_OVERLAP_CHARS)).trim();
    }
  }
  flush();

  return chunks.map((content, ordinal) => ({ ordinal, content }));
}

function getMigrationConnectionString(): string | null {
  return process.env.DATABASE_MIGRATION_URL?.trim() || process.env.DATABASE_ADMIN_URL?.trim() || null;
}

/**
 * Publishes the current compiled knowledge snapshot into PostgreSQL as a release
 * and activates it atomically (reusing stored embeddings for unchanged chunks).
 */
export async function publishCurrentKnowledgeRelease(): Promise<{
  ok: boolean;
  releaseId?: string;
  documents?: number;
  chunks?: number;
  embeddedNew?: number;
  error?: string;
  statusCode?: number;
}> {
  const connStr = getMigrationConnectionString();
  if (!connStr) {
    return {
      ok: false,
      statusCode: 503,
      error: 'DATABASE_MIGRATION_URL belum dikonfigurasi pada server.',
    };
  }

  const useEmbeddings = Boolean(process.env.GEMINI_API_KEY?.trim());
  const model = useEmbeddings ? process.env.RUSDI_EMBEDDING_MODEL || 'gemini-embedding-001' : 'none';
  const releaseId = `${snapshot.version}:${model}:768`;

  const client = new pg.Client({ connectionString: connStr, connectionTimeoutMillis: 6000 });
  try {
    await client.connect();
    const allChunks: { documentId: string; ordinal: number; content: string; vector: string | null }[] = [];
    const toEmbed: number[] = [];

    for (const document of snapshot.documents) {
      for (const chunk of chunkKnowledgeDocument(document)) {
        let stored: string | null = null;
        if (useEmbeddings) {
          const prev = await client.query(
            'SELECT c.embedding::text FROM knowledge_chunks c JOIN knowledge_releases r ON r.id=c.release_id WHERE c.document_id=$1 AND c.content=$2 AND r.embedding_model=$3 AND r.embedding_dimensions=768 AND c.embedding IS NOT NULL ORDER BY r.published_at DESC LIMIT 1',
            [document.id, chunk.content, model],
          );
          stored = prev.rows[0]?.embedding ?? null;
        }
        const idx = allChunks.length;
        allChunks.push({ documentId: document.id, ordinal: chunk.ordinal, content: chunk.content, vector: stored });
        if (useEmbeddings && !stored) toEmbed.push(idx);
      }
    }

    for (let i = 0; i < toEmbed.length; i += 4) {
      const batch = toEmbed.slice(i, i + 4);
      await Promise.all(
        batch.map(async (idx) => {
          const item = allChunks[idx];
          item.vector = vectorLiteral(await embed(item.content, 'RETRIEVAL_DOCUMENT'));
        }),
      );
    }

    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('rusdi-knowledge-publication'))");
    await client.query('UPDATE knowledge_releases SET active=false WHERE active=true');
    await client.query(
      'INSERT INTO knowledge_releases(id,bank_hash,source_hash,embedding_model,embedding_dimensions,active) VALUES($1,$2,$3,$4,768,false) ON CONFLICT(id) DO NOTHING',
      [releaseId, snapshot.bankHash, snapshot.sourceHash, model],
    );

    for (const document of snapshot.documents) {
      await client.query(
        'INSERT INTO knowledge_documents(release_id,id,title,content,keywords,action) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(release_id,id) DO UPDATE SET title=EXCLUDED.title,content=EXCLUDED.content,keywords=EXCLUDED.keywords,action=EXCLUDED.action',
        [releaseId, document.id, document.title, document.answer, JSON.stringify(document.keywords), document.action],
      );
    }

    for (const chunk of allChunks) {
      await client.query(
        'INSERT INTO knowledge_chunks(release_id,document_id,ordinal,content,embedding) VALUES($1,$2,$3,$4,$5::vector) ON CONFLICT(release_id,document_id,ordinal) DO UPDATE SET content=EXCLUDED.content,embedding=EXCLUDED.embedding',
        [releaseId, chunk.documentId, chunk.ordinal, chunk.content, chunk.vector],
      );
    }

    for (const form of snapshot.forms) {
      await client.query(
        'INSERT INTO questionnaire_forms(release_id,age_months,source_file,source_hash,source_sheet) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [releaseId, form.ageMonths, form.file, form.hash, form.sheet],
      );
      for (const question of form.questions) {
        await client.query(
          'INSERT INTO questionnaire_questions(release_id,age_months,number,source_text,app_text,category,original_category,source_row) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING',
          [releaseId, form.ageMonths, question.number, question.text, question.appText, question.category, question.originalCategory, question.row],
        );
      }
    }

    await client.query('UPDATE knowledge_releases SET active=true, published_at=NOW() WHERE id=$1', [releaseId]);
    await client.query('COMMIT');

    return {
      ok: true,
      releaseId,
      documents: snapshot.documents.length,
      chunks: allChunks.length,
      embeddedNew: toEmbed.length,
    };
  } catch (err: any) {
    await client.query('ROLLBACK').catch(() => {});
    return {
      ok: false,
      statusCode: 503,
      error: err?.code === 'ECONNREFUSED'
        ? 'PostgreSQL tidak dapat dijangkau saat ini.'
        : 'Gagal menerbitkan rilis pengetahuan ke PostgreSQL.',
    };
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * Atomically switches the active knowledge release in PostgreSQL (supports rollback).
 */
export async function activateKnowledgeRelease(releaseId: string): Promise<{
  ok: boolean;
  releaseId?: string;
  error?: string;
  statusCode?: number;
}> {
  const trimmed = releaseId.trim();
  if (!trimmed || trimmed.length > 160) {
    return { ok: false, statusCode: 400, error: 'Release ID tidak valid.' };
  }
  const connStr = getMigrationConnectionString();
  if (!connStr) {
    return {
      ok: false,
      statusCode: 503,
      error: 'DATABASE_MIGRATION_URL belum dikonfigurasi pada server.',
    };
  }

  const client = new pg.Client({ connectionString: connStr, connectionTimeoutMillis: 6000 });
  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('rusdi-knowledge-publication'))");
    const exists = await client.query('SELECT id FROM knowledge_releases WHERE id=$1', [trimmed]);
    if (exists.rowCount === 0) {
      await client.query('ROLLBACK');
      return { ok: false, statusCode: 404, error: 'Rilis pengetahuan tidak ditemukan.' };
    }
    await client.query('UPDATE knowledge_releases SET active=false WHERE active=true');
    await client.query('UPDATE knowledge_releases SET active=true WHERE id=$1', [trimmed]);
    await client.query('COMMIT');
    return { ok: true, releaseId: trimmed };
  } catch {
    await client.query('ROLLBACK').catch(() => {});
    return { ok: false, statusCode: 503, error: 'Gagal mengaktifkan / rollback rilis pengetahuan.' };
  } finally {
    await client.end().catch(() => {});
  }
}
