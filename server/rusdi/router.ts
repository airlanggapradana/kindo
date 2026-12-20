import { Router } from 'express';
import { rateLimit } from '../http.ts';
import { isRusdiRuntimeEnabled } from '../admin/metrics.ts';
import { activeRelease, parseChatInput, publicSource, questionnaireStats, respond, snapshot } from './service.ts';
import {
  createLiveEphemeralToken,
  executeLiveTool,
  isLiveVoiceConfigured,
  parseLiveTokenInput,
  parseLiveToolInput,
} from './live.ts';
import { getPool } from './database.ts';
import {
  formatNakesPatientsSource,
  formatUserScreeningSource,
  loadNakesPatientsContext,
  loadUserProfileMeta,
  loadUserScreeningContext,
  type RawNakesPatientsData,
  type RawUserScreeningData,
  type UserRequestContext,
} from './user-data.ts';
import type { LiveTokenInput, LiveTokenPayload } from './types.ts';
import type { UserRole } from '../../src/types.ts';

export interface RusdiRouterDeps {
  createLiveToken?: (input: LiveTokenInput, verifiedRole?: UserRole) => Promise<LiveTokenPayload>;
  loadUserData?: (uid: string, bearerToken?: string) => Promise<RawUserScreeningData>;
  loadNakesData?: (uid: string, bearerToken?: string) => Promise<RawNakesPatientsData>;
}

export function rusdiRouter(deps: RusdiRouterDeps = {}) {
  const router = Router();
  const issued = new Map<string, { uid: string; version: string; time: number }>();
  const enabled = () => isRusdiRuntimeEnabled();
  const createToken =
    deps.createLiveToken ??
    ((input: LiveTokenInput, verifiedRole?: UserRole) =>
      createLiveEphemeralToken(input, undefined, verifiedRole));

  const buildUserContext = (
    req: { headers: { authorization?: string } },
    uid: string | undefined,
    activeProfileId?: string,
  ): UserRequestContext | undefined => {
    if (!uid) return undefined;
    const bearerToken = req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
    return {
      uid,
      bearerToken,
      activeProfileId,
      loadUserData: deps.loadUserData,
      loadNakesData: deps.loadNakesData,
    };
  };

  const rememberIssued = (requestId: string, uid: string, version: string) => {
    if (issued.size >= 10000) {
      for (const [key, value] of issued) {
        if (Date.now() - value.time > 3600000) issued.delete(key);
      }
    }
    if (issued.size < 10000) issued.set(requestId, { uid, version, time: Date.now() });
  };

  router.get('/config', async (_req, res) => {
    if (!enabled()) { res.json({ enabled: false, liveVoiceReady: false }); return; }
    let semanticSearchReady = false;
    try { semanticSearchReady = (await activeRelease()).embedding_model !== 'none' && Boolean(process.env.GEMINI_API_KEY && process.env.RUSDI_GENERATION_MODEL); } catch {}
    res.json({
      enabled: true,
      semanticSearchReady,
      liveVoiceReady: isLiveVoiceConfigured(),
      version: snapshot.version,
    });
  });
  router.use((_req, res, next) => { if (!enabled()) { res.status(503).json({ error: 'Kinar sementara tidak tersedia.' }); return; } next(); });
  router.post('/chat', rateLimit(10, 100, { scope: 'rusdi_chat' }), async (req, res) => {
    const input = parseChatInput(req.body);
    if (!input) { res.status(400).json({ error: 'Pesan atau konteks percakapan tidak valid.' }); return; }
    const start = performance.now();
    const wantsStream = typeof req.headers.accept === 'string' && req.headers.accept.includes('text/event-stream');

    if (wantsStream) {
      let streamClosed = false;
      req.on('close', () => {
        streamClosed = true;
      });
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      const writeEvent = (payload: Record<string, unknown>) => {
        if (streamClosed || res.writableEnded) return;
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      try {
        const userContext = buildUserContext(req, res.locals.uid, input.activeProfileId);
        const answer = await respond(input, userContext, (progress) => {
          writeEvent({ type: 'progress', step: progress.step, label: progress.label });
        });
        rememberIssued(answer.requestId, res.locals.uid, answer.knowledgeVersion);
        console.info(JSON.stringify({ tag: 'RUSDI', requestId: answer.requestId, mode: answer.mode, version: answer.knowledgeVersion, durationMs: Math.round(performance.now() - start) }));
        writeEvent({ type: 'result', status: answer.mode === 'unavailable' ? 503 : 200, data: answer });
      } catch {
        writeEvent({ type: 'error', status: 503, error: 'Kinar belum dapat menjawab. Silakan coba lagi.' });
      } finally {
        if (!res.writableEnded) res.end();
      }
      return;
    }

    try {
      const userContext = buildUserContext(req, res.locals.uid, input.activeProfileId);
      const answer = await respond(input, userContext);
      rememberIssued(answer.requestId, res.locals.uid, answer.knowledgeVersion);
      console.info(JSON.stringify({ tag: 'RUSDI', requestId: answer.requestId, mode: answer.mode, version: answer.knowledgeVersion, durationMs: Math.round(performance.now() - start) }));
      res.status(answer.mode === 'unavailable' ? 503 : 200).json(answer);
    } catch { res.status(503).json({ error: 'Kinar belum dapat menjawab. Silakan coba lagi.' }); }
  });
  router.post('/live/token', rateLimit(6, 60, { scope: 'rusdi_live_token' }), async (req, res) => {
    const input = parseLiveTokenInput(req.body);
    if (!input) { res.status(400).json({ error: 'Parameter sesi suara live tidak valid.' }); return; }
    if (!isLiveVoiceConfigured() && !deps.createLiveToken) {
      res.status(503).json({ error: 'Fitur suara live Kinar belum tersedia saat ini.' });
      return;
    }
    const start = performance.now();
    try {
      const userContext = buildUserContext(req, res.locals.uid, input.activeProfileId);
      let verifiedRole: UserRole | undefined;
      if (userContext?.uid) {
        try {
          const meta = await loadUserProfileMeta(userContext);
          verifiedRole = meta.role;
        } catch {
          verifiedRole = undefined;
        }
      }
      const payload = await createToken(input, verifiedRole);
      res.locals.logSource = 'Gemini Live';
      console.info(JSON.stringify({ tag: 'RUSDI_LIVE', action: 'token', model: payload.model, apiVersion: payload.apiVersion, version: payload.knowledgeVersion, durationMs: Math.round(performance.now() - start) }));
      res.json(payload);
    } catch {
      res.status(503).json({ error: 'Sesi suara live Kinar belum dapat dimulai. Silakan coba lagi atau gunakan chat teks.' });
    }
  });
  router.post('/live/tool', rateLimit(30, 300, { scope: 'rusdi_live_tool' }), async (req, res) => {
    const input = parseLiveToolInput(req.body);
    if (!input) { res.status(400).json({ error: 'Permintaan pengetahuan live tidak valid.' }); return; }
    const start = performance.now();
    try {
      const userContext = buildUserContext(req, res.locals.uid, input.activeProfileId);
      const result = await executeLiveTool(input, userContext);
      if (result.requestId && result.requestId !== 'invalid-query') {
        rememberIssued(result.requestId, res.locals.uid, result.knowledgeVersion);
      }
      res.locals.logSource = 'Kinar Live Knowledge';
      console.info(JSON.stringify({ tag: 'RUSDI_LIVE', action: 'tool', tool: input.name, requestId: result.requestId, mode: result.mode, version: result.knowledgeVersion, durationMs: Math.round(performance.now() - start) }));
      res.status(result.mode === 'unavailable' ? 503 : 200).json(result);
    } catch {
      res.status(503).json({ error: 'Panduan KINDO sementara tidak dapat diakses.' });
    }
  });
  router.get('/questionnaires', async (req, res) => {
    const age = req.query.ageMonths;
    if (age != null && (typeof age !== 'string' || !/^\d{1,2}$/.test(age))) { res.status(400).json({ error: 'Usia tidak valid.' }); return; }
    try {
      const stats = await questionnaireStats();
      res.json({ ...stats, forms: age == null ? stats.forms : stats.forms.filter(form => form.ageMonths === Number(age)) });
    } catch { res.status(503).json({ error: 'Data formulir sedang diperbarui.' }); }
  });
  router.get('/sources/:id', async (req, res) => {
    const id = String(req.params.id);
    if (id === 'USER_SCREENING') {
      const userContext = buildUserContext(req, res.locals.uid);
      if (!userContext) { res.status(401).json({ error: 'Autentikasi diperlukan.' }); return; }
      try {
        const data = await loadUserScreeningContext(userContext);
        res.json({ ...formatUserScreeningSource(data), version: snapshot.version });
      } catch {
        res.status(503).json({ error: 'Ringkasan data skrining belum dapat dibuka.' });
      }
      return;
    }
    if (id === 'NAKES_PATIENTS') {
      const userContext = buildUserContext(req, res.locals.uid);
      if (!userContext) { res.status(401).json({ error: 'Autentikasi diperlukan.' }); return; }
      try {
        const data = await loadNakesPatientsContext(userContext);
        if (data.role !== 'nakes') {
          res.status(403).json({ error: 'Sumber ini khusus untuk Tenaga Kesehatan.' });
          return;
        }
        res.json({ ...formatNakesPatientsSource(data), version: snapshot.version });
      } catch {
        res.status(503).json({ error: 'Ringkasan pasien dampingan belum dapat dibuka.' });
      }
      return;
    }
    const source = publicSource(id);
    if (!source) { res.status(404).json({ error: 'Sumber tidak ditemukan.' }); return; }
    res.json(source);
  });
  router.post('/feedback', rateLimit(30, 200, { scope: 'rusdi_feedback' }), async (req, res) => {
    const { requestId, helpful, reason } = req.body ?? {};
    if (typeof requestId !== 'string' || typeof helpful !== 'boolean' || reason != null && !['incorrect','unclear','missing_source','other'].includes(reason)) { res.status(400).json({ error: 'Penilaian tidak valid.' }); return; }
    const entry = issued.get(requestId);
    if (!entry || entry.uid !== res.locals.uid || Date.now() - entry.time > 3600000) { res.status(403).json({ error: 'Penilaian tidak tersedia untuk percakapan ini.' }); return; }
    try {
      if (entry.version.endsWith(':snapshot')) { res.status(503).json({ error: 'Penilaian belum dapat disimpan. Silakan coba nanti.' }); return; }
      await getPool().query('INSERT INTO rusdi_feedback(request_id,uid,release_id,helpful,reason) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [requestId, res.locals.uid, entry.version, helpful, reason ?? null]);
      res.json({ saved: true });
    } catch { res.status(503).json({ error: 'Penilaian belum dapat disimpan. Silakan coba nanti.' }); }
  });
  return router;
}
