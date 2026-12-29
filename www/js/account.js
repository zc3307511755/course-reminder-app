/**
 * 独立模块：classly 个人账户与 Supabase 云端同步（零外部依赖，纯 Fetch REST API）
 * - 支持邮箱+密码注册/登录/退出登录
 * - 支持个人资料（昵称、头像、学校、专业、入学年份）
 * - 支持课表、多课表、作息设置、调休规则与考试倒计时的云端双向同步
 */
(function (global) {
  const CFG_KEY = 'classly_supabase_cfg_v1';
  const SESSION_KEY = 'classly_auth_session_v1';
  const PROFILE_CACHE_KEY = 'classly_profile_cache_v1';
  const LAST_SYNC_KEY = 'classly_last_sync_at_v1';

  // 已内置专属 Supabase 项目（classly，ap-southeast-1）公开连接信息（受 RLS 行级安全策略保护）
  const DEFAULT_SUPABASE_URL = 'https://ixskecgbmjrehsprmjpw.supabase.co';
  const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_TvWrVnZGHj11Yg2pHUuEiw_2dwjLQw_';

  function safeJson(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function getConfig() {
    const saved = safeJson(localStorage.getItem(CFG_KEY), {});
    const url = String(saved.url || DEFAULT_SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const anonKey = String(saved.anonKey || DEFAULT_SUPABASE_ANON_KEY || '').trim();
    return { url, anonKey };
  }

  function saveConfig(url, anonKey) {
    const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
    const cleanKey = String(anonKey || '').trim();
    localStorage.setItem(CFG_KEY, JSON.stringify({ url: cleanUrl, anonKey: cleanKey }));
    return { url: cleanUrl, anonKey: cleanKey };
  }

  function isConfigured() {
    const cfg = getConfig();
    return Boolean(cfg.url && cfg.anonKey && /^https?:\/\//.test(cfg.url));
  }

  function getSession() {
    return safeJson(localStorage.getItem(SESSION_KEY), null);
  }

  function saveSession(session) {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    const expiresAt = session.expires_at
      ? Number(session.expires_at)
      : Math.floor(Date.now() / 1000) + (Number(session.expires_in) || 3600);
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_at: expiresAt,
        user: session.user || null,
      })
    );
  }

  function getCachedProfile() {
    return safeJson(localStorage.getItem(PROFILE_CACHE_KEY), {
      nickname: '',
      avatar_url: '',
      school: '',
      major: '',
      enroll_year: '',
    });
  }

  function saveCachedProfile(profile) {
    localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile || {}));
  }

  function getLastSyncTime() {
    return localStorage.getItem(LAST_SYNC_KEY) || '';
  }

  function setLastSyncTime(iso) {
    localStorage.setItem(LAST_SYNC_KEY, iso || new Date().toISOString());
  }

  function parseErrorMsg(data, fallback) {
    if (!data) return fallback;
    return data.msg || data.error_description || data.message || data.error || fallback;
  }

  async function requestJson(url, options) {
    const resp = await fetch(url, options);
    const text = await resp.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = { message: text };
    }
    if (!resp.ok) {
      throw new Error(parseErrorMsg(data, `请求失败（HTTP ${resp.status}）`));
    }
    return data;
  }

  async function ensureValidSession() {
    const cfg = getConfig();
    if (!cfg.url || !cfg.anonKey) throw new Error('请先填写 Supabase 服务地址和 Anon Key');
    const session = getSession();
    if (!session || !session.access_token) throw new Error('尚未登录账号');

    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at && session.expires_at - nowSec > 60) {
      return session;
    }
    if (!session.refresh_token) return session;

    const refreshed = await requestJson(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    saveSession(refreshed);
    return getSession();
  }

  async function signUp(email, password) {
    const cfg = getConfig();
    if (!cfg.url || !cfg.anonKey) throw new Error('请先填写 Supabase 服务地址和 Anon Key');
    const data = await requestJson(`${cfg.url}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: String(email).trim(), password: String(password) }),
    });
    if (data && data.access_token) {
      saveSession(data);
      return { needVerify: false, user: data.user };
    }
    return { needVerify: true, user: data ? data.user : null };
  }

  async function signIn(email, password) {
    const cfg = getConfig();
    if (!cfg.url || !cfg.anonKey) throw new Error('请先填写 Supabase 服务地址和 Anon Key');
    const data = await requestJson(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: String(email).trim(), password: String(password) }),
    });
    saveSession(data);
    return data;
  }

  async function signOut() {
    try {
      const cfg = getConfig();
      const session = getSession();
      if (cfg.url && cfg.anonKey && session && session.access_token) {
        await fetch(`${cfg.url}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${session.access_token}`,
          },
        });
      }
    } catch (_) {}
    saveSession(null);
    localStorage.removeItem(PROFILE_CACHE_KEY);
    localStorage.removeItem(LAST_SYNC_KEY);
  }

  async function fetchProfile() {
    const cfg = getConfig();
    const session = await ensureValidSession();
    const userId = session.user && session.user.id;
    if (!userId) return getCachedProfile();

    const rows = await requestJson(
      `${cfg.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`,
      {
        method: 'GET',
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
        },
      }
    );
    const profile = (Array.isArray(rows) && rows[0]) || {
      id: userId,
      nickname: '',
      avatar_url: '',
      school: '',
      major: '',
      enroll_year: '',
    };
    saveCachedProfile(profile);
    return profile;
  }

  async function upsertProfile(patch) {
    const cfg = getConfig();
    const session = await ensureValidSession();
    const userId = session.user && session.user.id;
    if (!userId) throw new Error('用户信息无效，请重新登录');

    const payload = {
      id: userId,
      nickname: String(patch.nickname || '').trim().slice(0, 24),
      avatar_url: String(patch.avatar_url || ''),
      school: String(patch.school || '').trim().slice(0, 40),
      major: String(patch.major || '').trim().slice(0, 40),
      enroll_year: String(patch.enroll_year || '').trim().slice(0, 10),
      updated_at: new Date().toISOString(),
    };

    await requestJson(`${cfg.url}/rest/v1/profiles?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(payload),
    });
    saveCachedProfile(payload);
    return payload;
  }

  async function pushSyncData(bundle) {
    const cfg = getConfig();
    const session = await ensureValidSession();
    const userId = session.user && session.user.id;
    if (!userId) throw new Error('用户信息无效，请重新登录');

    const cleanSettings = { ...(bundle.settings || {}) };
    delete cleanSettings.bgImage;

    const payload = {
      user_id: userId,
      courses_json: bundle.courses || [],
      settings_json: cleanSettings,
      adjustments_json: bundle.adjustments || [],
      timetables_json: bundle.timetables || [],
      exams_json: bundle.exams || [],
      updated_at: new Date().toISOString(),
    };

    await requestJson(`${cfg.url}/rest/v1/user_sync_data?on_conflict=user_id`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(payload),
    });
    setLastSyncTime(payload.updated_at);
    return payload.updated_at;
  }

  async function pullSyncData() {
    const cfg = getConfig();
    const session = await ensureValidSession();
    const userId = session.user && session.user.id;
    if (!userId) throw new Error('用户信息无效，请重新登录');

    const rows = await requestJson(
      `${cfg.url}/rest/v1/user_sync_data?user_id=eq.${encodeURIComponent(userId)}&select=*`,
      {
        method: 'GET',
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${session.access_token}`,
        },
      }
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const row = rows[0];
    setLastSyncTime(row.updated_at || new Date().toISOString());
    return row;
  }

  global.ClasslyAccount = {
    getConfig,
    saveConfig,
    isConfigured,
    getSession,
    getCachedProfile,
    getLastSyncTime,
    signUp,
    signIn,
    signOut,
    fetchProfile,
    upsertProfile,
    pushSyncData,
    pullSyncData,
  };
})(window);
