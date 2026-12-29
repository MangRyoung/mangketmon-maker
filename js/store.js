/* ---------- 공유 DB 어댑터 (Supabase) ----------
   제작기(maker.js)의 공유 저장 코드는 Firestore 비슷한 아주 작은 인터페이스만 쓴다.
     db.collection(kind).onSnapshot(ok, err)   → 처음엔 {docs:[{id,data()}]}, 그 뒤엔 {docChanges():[{type,doc:{id,data()}}]}
     db.doc('kind/id').set(obj) / .delete()
   이 파일은 그 인터페이스를 Supabase 테이블 하나(docs: kind, id, data jsonb)로 구현한다.
   설정은 js/config.js 의 window.MKM_CONFIG 에서 읽는다. */
'use strict';
window.MKM_STORE = (() => {
  const cfg = () => window.MKM_CONFIG || {};
  const configured = () => !!(cfg().supabaseUrl && cfg().supabaseKey);
  const TABLE = () => cfg().table || 'docs';
  const PAGE = 1000;
  function mapErr(e) {
    const err = new Error((e && (e.message || e.details)) || String(e));
    const c = (e && e.code) || '',
      st = e && e.status;
    if (/fetch|network|NetworkError|Load failed|ECONN|timeout/i.test(err.message)) err.code = 'unavailable';
    else if (c === 'PT401' || c === 'PT403') err.code = 'need_login';
    else if (c === '42501' || c === 'PGRST301' || st === 401 || st === 403) err.code = 'not_granted';
    else if (st === 429) err.code = 'resource_exhausted';
    else if (c === 'PGRST102' || c === '22023' || c === '54000' || st === 413) err.code = 'invalid_argument';
    else if (c === '53100' || c === '53400') err.code = 'quota_exceeded';
    else err.code = 'unknown';
    err.raw = e;
    return err;
  }
  const canon = o =>
    JSON.stringify(o, (k, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map(x => [x, v[x]])
          )
        : v
    );
  const mkDoc = (id, data) => ({ id, data: () => data });
  /* 10-29 망령 「노트처럼 바뀐 것만 받게」: 받은 문서를 이 브라우저(IndexedDB)에 두고, 다음에 열 때는 마지막으로 본 수정 시각 1분 전부터 바뀐 행 + id 목록만 받는다.
    사본이 없거나 7일 넘었거나 읽기에 실패하면 예전처럼 전부 받는다. 사본은 「받은 그대로」라 제작기의 저장 판단은 예전과 같다 */
  const IDB = { db: null, p: null };
  function idb() {
    if (IDB.p) return IDB.p;
    IDB.p = new Promise(res => {
      try {
        if (!window.indexedDB) return res(null);
        const r = indexedDB.open('mkm_cache', 1);
        r.onupgradeneeded = () => {
          try {
            r.result.createObjectStore('kinds');
          } catch (e) {}
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
        r.onblocked = () => res(null);
      } catch (e) {
        res(null);
      }
    });
    return IDB.p;
  }
  const cKey = kind => (cfg().supabaseUrl || '') + '|' + TABLE() + '|' + kind;
  async function cacheGet(kind) {
    const d = await idb();
    if (!d) return null;
    return new Promise(res => {
      try {
        const q = d.transaction('kinds', 'readonly').objectStore('kinds').get(cKey(kind));
        q.onsuccess = () => {
          const c = q.result;
          res(c && c.v === 1 && c.at && c.rows && Date.now() - c.t < 7 * 864e5 ? c : null);
        };
        q.onerror = () => res(null);
      } catch (e) {
        res(null);
      }
    });
  }
  async function cachePut(kind, c) {
    const d = await idb();
    if (!d) return;
    try {
      d.transaction('kinds', 'readwrite').objectStore('kinds').put(c, cKey(kind));
    } catch (e) {}
  }

  function makeDB(client) {
    const cols = new Map();
    /* 11-03: 연결 상태 알림 — 제작기 상단 상태 점이 쓴다. 'ok' (읽기 · 구독 성공) / 'off' (실시간 채널 오류 · 네트워크 실패, code 와 함께) */
    const stateCb = new Set();
    let state = 'ok';
    function setState(s, code) {
      state = s;
      for (const f of stateCb)
        try {
          f(s, code);
        } catch (e) {}
    }
    /* since(ISO 시각)를 주면 그 뒤에 고쳐진 행만 (10-23 이그레스: 다시 맞출 때 그림 든 시트까지 전부 받지 않게) */
    const IDS_GAP_MS = 600000;
    const AWAY_MIN_MS = 30000;
    const PARK_MS = 180000;
    async function fetchAll(kind, since) {
      const out = [];
      let from = 0;
      for (;;) {
        let q = client.from(TABLE()).select('id,data,updated_at').eq('kind', kind);
        if (since) q = q.gt('updated_at', since);
        const r = await q.order('id').range(from, from + PAGE - 1);
        if (r.error) throw mapErr(r.error);
        const rows = r.data || [];
        out.push(...rows);
        if (rows.length < PAGE) break;
        from += PAGE;
      }
      return out;
    }
    /* 지금 있는 id 만 — 지워진 행 찾기용 (내용은 받지 않는다) */
    async function fetchIds(kind) {
      const out = [];
      let from = 0;
      for (;;) {
        const r = await client
          .from(TABLE())
          .select('id')
          .eq('kind', kind)
          .order('id')
          .range(from, from + PAGE - 1);
        if (r.error) throw mapErr(r.error);
        const rows = r.data || [];
        for (const x of rows) out.push(x.id);
        if (rows.length < PAGE) break;
        from += PAGE;
      }
      return out;
    }
    async function fetchOne(kind, id) {
      const r = await client.from(TABLE()).select('id,data').eq('kind', kind).eq('id', id).maybeSingle();
      if (r.error) throw mapErr(r.error);
      return r.data;
    }
    function collection(kind) {
      if (cols.has(kind)) return cols.get(kind);
      const st = { cache: new Map(), cb: null, err: null, ready: false, chan: null, subs: 0, resyncing: false, again: false, at: 0 };
      const seen = t => {
        const ms = Date.parse(t || '');
        if (ms > st.at) st.at = ms;
      }; /* 받은 행 중 가장 늦은 수정 시각 (서버 시계) */
      let saveT = null;
      const save = () => {
        clearTimeout(saveT);
        saveT = setTimeout(() => {
          if (st.ready && st.at) cachePut(kind, { v: 1, t: st.t0 || Date.now(), at: st.at, rows: Object.fromEntries(st.cache) });
        }, 1500);
      };
      function emit(changes) {
        if (changes.length) {
          save();
          if (st.cb) st.cb({ docs: [...st.cache.entries()].map(([id, d]) => mkDoc(id, d)), docChanges: () => changes });
        }
      }
      function apply(id, data) {
        const j = canon(data);
        const had = st.cache.has(id);
        if (had && canon(st.cache.get(id)) === j) return null;
        st.cache.set(id, data);
        return { type: had ? 'modified' : 'added', doc: mkDoc(id, data) };
      }
      function remove(id) {
        if (!st.cache.has(id)) return null;
        const d = st.cache.get(id);
        st.cache.delete(id);
        return { type: 'removed', doc: mkDoc(id, d) };
      }
      async function resync() {
        if (st.resyncing) {
          st.again = true;
          return st.rp;
        }
        st.resyncing = true;
        let done;
        st.rp = new Promise(r => (done = r));
        try {
          do {
            st.again = false;
            /* 10-23 이그레스: 마지막으로 본 수정 시각 1분 전부터 바뀐 행만 받고, 지워진 행은 id 목록으로 찾는다. 본 적이 없으면 전부 */
            const since = st.at ? new Date(st.at - 60000).toISOString() : null;
            const rows = await fetchAll(kind, since);
            const idsDue = since && Date.now() - (st.idsAt || 0) >= IDS_GAP_MS;
            const ids = idsDue ? new Set(await fetchIds(kind)) : null;
            if (idsDue) st.idsAt = Date.now();
            const sweep = !since || idsDue;
            const got = new Set(),
              ch = [];
            for (const r of rows) {
              got.add(r.id);
              seen(r.updated_at);
              const c = apply(r.id, r.data || {});
              if (c) ch.push(c);
            }
            for (const id of sweep ? [...st.cache.keys()] : [])
              if (!(ids ? ids.has(id) : got.has(id))) {
                const c = remove(id);
                if (c) ch.push(c);
              }
            emit(ch);
            st.syncAt = Date.now();
            setState('ok');
          } while (st.again);
        } catch (e) {
          const me = mapErr(e);
          if (me.code === 'unavailable') setState('off', me.code);
          if (st.err) st.err(me);
        } finally {
          st.resyncing = false;
          done();
        }
      }
      async function onRow(payload) {
        try {
          if (payload.eventType === 'DELETE') {
            /* Realtime 은 DELETE 에 kind 필터를 걸지 않으므로 다른 kind 의 삭제는 여기서 거른다 (replica identity full 이라 old 에 kind 가 있다) */ const o =
              payload.old || {};
            if (o.kind != null && o.kind !== kind) return;
            const id = o.id;
            if (id == null) return resync();
            const c = remove(id);
            if (c) emit([c]);
            return;
          }
          const n = payload.new || {};
          let id = n.id,
            data = n.data;
          seen(n.updated_at);
          if (id == null) return resync();
          if (data === undefined || (payload.errors && payload.errors.length)) {
            const row = await fetchOne(kind, id);
            if (!row) {
              const c = remove(id);
              if (c) emit([c]);
              return;
            }
            data = row.data;
          }
          const c = apply(id, data || {});
          if (c) emit([c]);
        } catch (e) {
          if (st.err) st.err(mapErr(e));
        }
      }
      function subscribe() {
        const ch = client
          .channel('docs:' + kind)
          .on('postgres_changes', { event: '*', schema: 'public', table: TABLE(), filter: 'kind=eq.' + kind }, onRow)
          .subscribe(status => {
            if (st.chan !== ch) return;
            if (status === 'SUBSCRIBED') {
              st.subs++;
              resync();
            } /* 처음 읽은 뒤 구독이 붙기까지 사이의 남의 변경도 잡는다 (점검 6-5) — 10-23 부터는 그 사이 바뀐 행만 */ else if (
              status === 'CHANNEL_ERROR' ||
              status === 'TIMED_OUT' ||
              status === 'CLOSED'
            ) {
              setState('off', 'realtime_' + status.toLowerCase());
              if (st.err) st.err(Object.assign(new Error('realtime ' + status), { code: 'unavailable' }));
            }
          });
        st.chan = ch;
      }
      /* 12-14 망령 「supa 사용량도 체크나 개선하고」: 열 때 방금 받은 id 목록(또는 전체)을 구독이 붙자마자 도는 resync 가 또 받고 있었다(종류마다 두 번) — 받은 시각(idsAt)을 적어 10분 간격(IDS_GAP_MS)에 맡긴다 */
      const col = {
        onSnapshot(cb, err) {
          st.cb = cb;
          st.err = err || null;
          (async () => {
            try {
              let c = null;
              try {
                c = await cacheGet(kind);
              } catch (e) {}
              if (c) {
                try {
                  const since = new Date(c.at - 60000).toISOString();
                  const [rows, ids] = await Promise.all([fetchAll(kind, since), fetchIds(kind)]);
                  const have = new Set(ids);
                  st.idsAt = Date.now();
                  for (const id in c.rows) if (have.has(id)) st.cache.set(id, c.rows[id]);
                  st.at = c.at;
                  for (const r of rows) {
                    st.cache.set(r.id, r.data || {});
                    seen(r.updated_at);
                  }
                  st.t0 = c.t;
                  st.got = { delta: rows.length, all: st.cache.size };
                } catch (e) {
                  st.cache.clear();
                  st.at = 0;
                  c = null;
                }
              }
              if (!c) {
                const rows = await fetchAll(kind);
                for (const r of rows) {
                  st.cache.set(r.id, r.data || {});
                  seen(r.updated_at);
                }
                st.t0 = Date.now();
                st.idsAt = Date.now();
                st.got = { full: rows.length };
              }
              st.ready = true;
              st.syncAt = Date.now();
              save();
              cb({ docs: [...st.cache.entries()].map(([id, d]) => mkDoc(id, d)), docChanges: () => [] });
              subscribe();
            } catch (e) {
              if (err) err(mapErr(e));
            }
          })();
          return () => {
            if (st.chan) client.removeChannel(st.chan);
          };
        },
        resync,
        age: () => (st.ready ? Date.now() - (st.syncAt || 0) : 0),
        resub() {
          if (!st.ready) return;
          try {
            if (st.chan) client.removeChannel(st.chan);
          } catch (e) {}
          st.chan = null;
          subscribe();
        },
        park() {
          const ch = st.chan;
          if (!ch) return;
          st.chan = null;
          try {
            client.removeChannel(ch);
          } catch (e) {}
        }
      };
      cols.set(kind, col);
      return col;
    }
    /* 11-02: 올리기 전에 — 마지막으로 공유 DB 와 맞춘 지 ms 넘은 종류는 먼저 맞춘다 (실시간이 조용히 끊긴 탭이 옛 값으로 덮지 않게) */
    async function fresh(ms, kinds) {
      const L = [];
      for (const [k, c] of cols) if ((!kinds || kinds.includes(k)) && c.age() > ms) L.push(c.resync());
      if (L.length) await Promise.all(L);
      return L.length;
    }
    function doc(path) {
      const i = path.indexOf('/');
      const kind = path.slice(0, i),
        id = path.slice(i + 1);
      return {
        async set(data) {
          const r = await client.from(TABLE()).upsert({ kind, id, data }, { onConflict: 'kind,id' });
          if (r.error) throw mapErr(r.error);
        },
        async delete() {
          const r = await client.from(TABLE()).delete().eq('kind', kind).eq('id', id);
          if (r.error) throw mapErr(r.error);
        }
      };
    }
    // 창이 다시 보이거나 네트워크가 돌아오면 전체를 한 번 맞춰 본다
    const resyncAll = () => {
      for (const c of cols.values()) c.resync();
    };
    /* 12-02 망령 「줄일 방도가 어떻게 없나」(Supabase 전송량): 창이 다시 보일 때마다 종류마다 「바뀐 것 + id 목록 전부」를 다시 받고 있었다(id 목록만 하루 6,000건) —
      ① 잠깐(AWAY_MIN_MS 미만) 가렸다 돌아온 것은 실시간이 그대로 붙어 있으니 다시 받지 않는다 ② 지워진 것 찾기용 id 목록은 종류마다 IDS_GAP_MS 에 한 번만(지움은 실시간 DELETE 로도 온다) */
    let hiddenAt = 0;
    /* 12-02 망령 「계속 계속 해봐」(Supabase 전송량 · 실시간): 가려 둔 창도 남이 고칠 때마다 문서 전체를 실시간으로 받고 있었다(일주일 실시간 변경 14만 건) —
      PARK_MS 넘게 가려 둔 창은 실시간 구독을 떼고, 다시 보일 때 붙이면서 그 사이 바뀐 것만 받는다. 떼는 동안의 CLOSED 는 끊김으로 보지 않는다(subscribe 의 st.chan 확인) */
    let parkTimer = null;
    let parked = false;
    const parkAll = () => {
      if (document.visibilityState === 'visible') return;
      parked = true;
      for (const c of cols.values()) c.park();
    };
    document.addEventListener('visibilitychange', () => {
      clearTimeout(parkTimer);
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now();
        parkTimer = setTimeout(parkAll, PARK_MS);
        return;
      }
      if (parked) {
        parked = false;
        for (const c of cols.values()) c.resub();
        return;
      }
      if (!hiddenAt || Date.now() - hiddenAt >= AWAY_MIN_MS) resyncAll();
    });
    window.addEventListener('online', resyncAll);
    /* 11-03: 실시간 채널을 다시 붙이고(끊긴 것은 떼고) 전부 다시 맞춘다 — 「다시 연결」 */
    function reconnect() {
      for (const c of cols.values()) c.resub();
      resyncAll();
    }
    return {
      collection,
      doc,
      canWrite: true,
      resyncAll,
      fresh,
      reconnect,
      onState(f) {
        stateCb.add(f);
        return () => stateCb.delete(f);
      },
      state: () => state,
      /* 보안 정의자 RPC (이력 · 최근 지운 것, patch_2026-11-03). 함수가 없으면 code 'no_rpc' */
      async rpc(name, args) {
        const r = await client.rpc(name, args || {});
        if (r.error) {
          const e = mapErr(r.error);
          if (
            /function|PGRST202|404|does not exist|not find/i.test(String(r.error.message || '') + (r.error.code || '') + (r.error.status || '')) ||
            r.error.code === 'PGRST202' ||
            r.error.code === '42883'
          )
            e.code = 'no_rpc';
          throw e;
        }
        return r.data;
      }
    };
  }

  async function connect() {
    if (!configured()) return null;
    if (!window.supabase || !supabase.createClient) throw new Error('supabase-js를 불러오지 못했습니다');
    /* 12-29 망령 「오히려 DB가 관리 더 중요해」: 저장 요청에 로그인 표를 붙인다 — docs 는 로그인한 계정만 고칠 수 있다(웹툴 js/dcauth.js) */
    const client = supabase.createClient(cfg().supabaseUrl, cfg().supabaseKey, {
      realtime: { params: { eventsPerSecond: 20 } },
      global: window.OM_DC ? { fetch: window.OM_DC.fetch } : {}
    });
    return makeDB(client);
  }
  return { connect, configured, makeDB, mapErr };
})();
