/* ==========================================================================
   AI 비서실 대시보드 (정적 프론트엔드)
   - Google 로그인 게이트: 클라이언트 ID 만 config.js, 세션은 sessionStorage
   - 탭 2개: 비서실 지시(25초 폴링) / 에이전트 채팅방(28초 동기화)
   - 3인 구분: 나(오른쪽 노랑) · 피클 AI(왼쪽 민트) · 메타 뮤즈(왼쪽 연보라)
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.AO_CONFIG || {};
  var RELAY = String(CFG.RELAY_URL || '').replace(/\/+$/, '');
  var PARAMS = new URLSearchParams(location.search);
  var PREVIEW = PARAMS.has('preview');

  var POLL_DIRECT_MS = 25000;
  var POLL_ROOM_MS = 28000;

  var K = {
    token: 'ao.session',
    email: 'ao.email',
    target: 'ao.target',
    mode: 'ao.roomMode',
    turns: 'ao.meetingTurns',
    sent: 'ao.sentIds',
    hidden: 'ao.hidden',
    tab: 'ao.tab'
  };

  var ROLES = {
    me: { label: '나', avatar: '🙋', cls: 'me' },
    pickle: { label: '피클 AI', avatar: '🥒', cls: 'pickle' },
    muse: { label: '메타 뮤즈', avatar: '🎼', cls: 'muse' }
  };

  var MEETING_HEAD = /^\[자동 회의\s*(\d+)\/(\d+)\][^\n]*\n?/;

  var once = { acked: new Set() };
  var toastTimer = null;

  var state = {
    preview: false,
    email: '',
    tab: 'direct',
    target: 'muse',
    roomMode: 'single',
    meetingTurns: 4,
    feed: [],
    sentIds: [],
    hidden: new Set(),
    timer: null,
    busy: false
  };

  /* ── 작은 도구들 ─────────────────────────────────────────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var ss = {
    get: function (key, fallback) {
      try { var v = sessionStorage.getItem(key); return v === null ? (fallback === undefined ? null : fallback) : v; }
      catch (e) { return fallback === undefined ? null : fallback; }
    },
    set: function (key, value) { try { sessionStorage.setItem(key, String(value)); } catch (e) {} },
    del: function (key) { try { sessionStorage.removeItem(key); } catch (e) {} },
    json: function (key, fallback) {
      try { var raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
      catch (e) { return fallback; }
    }
  };

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function roleOfSource(source) { return source === 'pickle' ? 'pickle' : 'muse'; }

  function stripHeader(item) {
    var text = String(item.message || '');
    if (!item.meeting_id) return text;
    var m = text.match(MEETING_HEAD);
    if (!m) return text;
    var rest = text.slice(m[0].length).trim();
    return rest || String(item.topic || '');
  }

  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 132) + 'px';
  }

  function throttle(fn, wait) {
    var last = 0;
    return function () {
      var now = Date.now();
      if (now - last < wait) return;
      last = now;
      return fn.apply(this, arguments);
    };
  }

  function toast(message) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ── API ────────────────────────────────────────────────────── */
  function ApiError(status, code, message) {
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.message = message || '요청에 실패했습니다.';
  }
  ApiError.prototype = Object.create(Error.prototype);

  function api(path, options) {
    var opts = options || {};
    if (state.preview) return Promise.reject(new ApiError(0, 'preview', '미리보기 모드에서는 전송할 수 없습니다.'));
    if (!RELAY || RELAY.indexOf('PUT-YOUR') !== -1) {
      return Promise.reject(new ApiError(0, 'not_configured', 'config.js 의 RELAY_URL 을 먼저 채워 주세요.'));
    }
    var headers = { Accept: 'application/json' };
    var token = ss.get(K.token);
    if (token) headers.Authorization = 'Bearer ' + token;
    if (opts.body !== undefined && opts.body !== null) headers['Content-Type'] = 'application/json';

    return fetch(RELAY + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    }).catch(function () {
      throw new ApiError(0, 'network', '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도합니다.');
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401 && !opts.allow401) {
          logout('세션이 만료됐습니다. 다시 로그인해 주세요.');
          throw new ApiError(401, 'unauthorized', '세션이 만료됐습니다.');
        }
        if (!res.ok) {
          var message = data && data.message;
          if (!message) {
            message = res.status === 429
              ? '요청이 너무 많습니다. 잠시 뒤 다시 시도하세요.'
              : '요청에 실패했습니다. (' + res.status + ')';
          }
          throw new ApiError(res.status, (data && data.code) || 'http_' + res.status, message);
        }
        return data || {};
      });
    });
  }

  /* ── 로그인 게이트 ──────────────────────────────────────────── */
  function gateNote(message, isError) {
    var el = $('#gate-note');
    el.textContent = message;
    el.classList.toggle('is-error', Boolean(isError));
  }

  function showFallback(message) {
    var btn = $('#gsi-fallback');
    btn.hidden = false;
    var slot = $('#gsi-button');
    if (slot) slot.innerHTML = '';
    btn.onclick = function () {
      gateNote(message || 'config.js 의 GOOGLE_CLIENT_ID 를 먼저 채워 주세요.', true);
    };
    if (message) gateNote(message, true);
  }

  function loadGsi() {
    var script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = function () {
      try {
        window.google.accounts.id.initialize({
          client_id: CFG.GOOGLE_CLIENT_ID,
          callback: onCredential,
          auto_select: false,
          cancel_on_tap_outside: true
        });
        var slot = $('#gsi-button');
        slot.innerHTML = '';
        window.google.accounts.id.renderButton(slot, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'signin_with',
          logo_alignment: 'left',
          locale: 'ko'
        });
        $('#gsi-fallback').hidden = true;
      } catch (err) {
        showFallback('Google 로그인 버튼을 만들지 못했습니다. 새로고침해 주세요.');
      }
    };
    script.onerror = function () {
      showFallback('Google 로그인 스크립트를 불러오지 못했습니다.');
    };
    document.head.appendChild(script);
  }

  function onCredential(response) {
    if (!response || !response.credential) {
      gateNote('Google 로그인 응답이 비어 있습니다. 다시 시도해 주세요.', true);
      return;
    }
    gateNote('확인 중…', false);
    api('/api/auth/google', {
      method: 'POST',
      body: { id_token: response.credential },
      allow401: true
    }).then(function (data) {
      ss.set(K.token, data.token);
      ss.set(K.email, data.email || '');
      state.email = data.email || '';
      showApp();
      return loadFeed();
    }).catch(function (err) {
      gateNote(err.status === 403 ? '이 계정은 허용 목록에 없습니다. ALLOWED_EMAILS 를 확인해 주세요.' : err.message, true);
    });
  }

  function logout(message) {
    ss.del(K.token);
    ss.del(K.email);
    state.email = '';
    state.feed = [];
    stopTimer();
    $('#app').hidden = true;
    $('#gate').hidden = false;
    $('#chat-list').replaceChildren();
    $('#direct-log').replaceChildren();
    $('#tab-dot').hidden = true;
    if (message) gateNote(message, false);
  }

  function showApp() {
    $('#gate').hidden = true;
    $('#app').hidden = false;
    $('#who').textContent = state.email || '';
    setTab(state.tab);
    applyMode();
    startTimer();
  }

  /* ── 공통 렌더 조각 ─────────────────────────────────────────── */
  function msgNode(who, text, timeIso) {
    var role = ROLES[who] || ROLES.muse;
    var row = document.createElement('div');
    row.className = 'msg ' + role.cls;
    row.innerHTML =
      '<div class="avatar" aria-hidden="true">' + role.avatar + '</div>' +
      '<div class="msg-body">' +
        '<div class="name">' + escapeHtml(role.label) + '</div>' +
        '<div class="bubble">' + escapeHtml(text) + '</div>' +
        (timeIso ? '<div class="time">' + escapeHtml(fmtTime(timeIso)) + '</div>' : '') +
      '</div>';
    return row;
  }

  function waitingNode(who) {
    var role = ROLES[who] || ROLES.muse;
    var row = document.createElement('div');
    row.className = 'msg ' + role.cls;
    row.innerHTML =
      '<div class="avatar" aria-hidden="true">' + role.avatar + '</div>' +
      '<div class="msg-body">' +
        '<div class="name">' + escapeHtml(role.label) + '</div>' +
        '<div class="bubble is-waiting">다음 답변을 기다려요.' +
          '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div>' +
      '</div>';
    return row;
  }

  function badgeNode(item) {
    var label = ROLES[roleOfSource(item.source)].label;
    var done = item.status === 'done';
    var row = document.createElement('div');
    row.className = 'badge-row';
    var badge = document.createElement('span');
    badge.className = 'badge' + (done ? ' is-done' : '');
    badge.textContent = '🤝 회의 ' + item.turn_index + '/' + item.max_turns + ' · ' + label + (done ? ' 전달 완료' : '에게 전달 중');
    row.appendChild(badge);
    return row;
  }

  /* ── 채팅방 ─────────────────────────────────────────────────── */
  function visibleFeed() {
    return state.feed.filter(function (item) { return !state.hidden.has(item.id); });
  }

  function renderRoom(forceBottom) {
    var list = $('#chat-list');
    var scroll = $('#chat-scroll');
    var pinned = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 90;
    var items = visibleFeed();

    // 상태 바가 먼저 높이를 가져가므로, 스크롤 전에 확정한다
    updateRoomStatus();

    if (!items.length) {
      if (state.feed.length) {
        list.innerHTML = '<div class="chat-empty"><strong>대화를 정리했습니다</strong>화면에서만 가려 둔 상태입니다. 기록은 그대로 남아 있어요.<br />아래 <b>되돌리기</b>를 누르면 다시 보입니다.</div>';
      } else {
        list.innerHTML = '<div class="chat-empty"><strong>아직 대화가 없습니다</strong>아래에서 💬 1회 질문을 보내거나,<br />🤝 자동 회의를 켜고 주제를 던져 보세요.<br />회의는 4·6·8턴 중에서 고를 수 있습니다.</div>';
      }
    } else {
      var frag = document.createDocumentFragment();
      items.forEach(function (item) {
        if (item.meeting_id && Number(item.turn_index) >= 2) {
          frag.appendChild(badgeNode(item));
        } else {
          frag.appendChild(msgNode('me', stripHeader(item), item.created_at));
        }
        if (item.reply) {
          frag.appendChild(msgNode(roleOfSource(item.source), item.reply, item.replied_at));
        } else if (item.status === 'pending') {
          frag.appendChild(waitingNode(roleOfSource(item.source)));
        }
      });
      list.replaceChildren(frag);
    }

    if (forceBottom || pinned) {
      scroll.scrollTop = scroll.scrollHeight;
      requestAnimationFrame(function () {
        if (forceBottom || pinned) scroll.scrollTop = scroll.scrollHeight;
      });
    }
  }

  function updateRoomStatus() {
    var el = $('#room-status');
    var live = null;
    for (var i = state.feed.length - 1; i >= 0; i -= 1) {
      if (state.feed[i].meeting_id && state.feed[i].status === 'pending') { live = state.feed[i]; break; }
    }
    if (!live) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.innerHTML = '🤝 회의 <b>' + escapeHtml(live.turn_index + '/' + live.max_turns) + '</b> 진행 중 · 다음 답변: <b>' +
      escapeHtml(ROLES[roleOfSource(live.source)].label) + '</b>';
  }

  function renderDirect() {
    var log = $('#direct-log');
    var items = state.sentIds
      .map(function (id) {
        for (var i = 0; i < state.feed.length; i += 1) {
          if (state.feed[i].id === id) return state.feed[i];
        }
        return null;
      })
      .filter(Boolean)
      .reverse();

    if (!items.length) {
      log.innerHTML = '<div class="direct-empty">아직 보낸 지시가 없습니다.<br />위에서 대상을 고르고 한 번만 물어보세요.</div>';
      return;
    }

    var frag = document.createDocumentFragment();
    items.forEach(function (item) {
      var who = roleOfSource(item.source);
      var done = item.status === 'done' && Boolean(item.reply);
      var card = document.createElement('div');
      card.className = 'qa-card';
      card.innerHTML =
        '<div class="qa-row qa-q">' +
          '<div class="qa-head"><span class="qa-tag me">🙋 나</span><span>' + escapeHtml(fmtTime(item.created_at)) + '</span></div>' +
          '<p class="qa-text">' + escapeHtml(stripHeader(item)) + '</p>' +
        '</div>' +
        '<div class="qa-row' + (done ? '' : ' qa-pending') + '">' +
          '<div class="qa-head"><span class="qa-tag ' + who + '">' + ROLES[who].avatar + ' ' + escapeHtml(ROLES[who].label) + '</span>' +
            (done ? '<span>' + escapeHtml(fmtTime(item.replied_at)) + '</span>' : '<span>답변 대기 중…</span>') + '</div>' +
          '<p class="qa-text">' + (done ? escapeHtml(item.reply) : '25초마다 확인하고 있습니다. 답변이 도착하면 여기에 바로 표시됩니다.') + '</p>' +
        '</div>';
      frag.appendChild(card);
    });
    log.replaceChildren(frag);
  }

  /* ── 확인(ack) ──────────────────────────────────────────────── */
  function ackVisible(items) {
    if (state.preview) return;
    var ids = [];
    items.forEach(function (item) {
      if (item.reply && !item.acked && !once.acked.has(item.id)) {
        once.acked.add(item.id);
        ids.push(item.id);
      }
    });
    if (!ids.length) return;
    api('/api/muse-chat/ack', { method: 'POST', body: { ids: ids } }).catch(function () { /* 다음 동기화에서 재시도 */ });
  }

  /* ── 피드 동기화 ────────────────────────────────────────────── */
  function mergeFeed(incoming) {
    var map = {};
    var order = [];
    (incoming || []).forEach(function (item) {
      if (!item || !item.id) return;
      map[item.id] = item;
      order.push(item.id);
    });
    // 방금 보낸 항달이 아직 서버 응답에 없을 수 있으므로 로컬 항목을 보존한다
    state.feed.forEach(function (item) {
      if (item && item.id && !map[item.id]) {
        map[item.id] = item;
        order.push(item.id);
      }
    });
    return order.map(function (id) { return map[id]; }).sort(function (a, b) {
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
  }

  function loadFeed() {
    if (state.preview) return Promise.resolve();
    return api('/api/agent-chat/feed?limit=200').then(function (data) {
      state.feed = mergeFeed(data.items);
      if (state.tab === 'room') renderRoom();
      else renderDirect();
      ackVisible(state.feed);
      var dot = $('#tab-dot');
      dot.hidden = !(data.pending > 0 && state.tab !== 'room');
      return data;
    }).catch(function (err) {
      if (err && err.status === 401) return;
      if (err && err.status === 429) return;
      if (state.tab === 'room') toast(err.message || '동기화에 실패했습니다.');
    });
  }

  function tick() {
    if (state.preview) return;
    loadFeed();
  }

  function startTimer() {
    stopTimer();
    if (state.preview) return;
    var interval = state.tab === 'direct' ? POLL_DIRECT_MS : POLL_ROOM_MS;
    state.timer = setInterval(function () {
      if (!document.hidden) tick();
    }, interval);
  }

  function stopTimer() {
    if (state.timer) clearInterval(state.timer);
    state.timer = null;
  }

  /* ── 탭 / 모드 ──────────────────────────────────────────────── */
  function setTab(tab) {
    state.tab = tab === 'room' ? 'room' : 'direct';
    ss.set(K.tab, state.tab);
    $$('.tab').forEach(function (btn) {
      var active = btn.dataset.tab === state.tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('#panel-direct').hidden = state.tab !== 'direct';
    $('#panel-room').hidden = state.tab !== 'room';
    if (state.tab === 'room') {
      renderRoom(true);
      $('#tab-dot').hidden = true;
    } else {
      renderDirect();
    }
    startTimer();
    tick();
  }

  function applyMode() {
    var meeting = state.roomMode === 'meeting';
    $$('#mode-toggle .mode-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', (btn.dataset.mode === 'meeting') === meeting);
    });
    $('#meeting-pills').hidden = !meeting;
    $$('#meeting-pills .pill').forEach(function (btn) {
      btn.classList.toggle('is-active', Number(btn.dataset.turns) === state.meetingTurns);
    });
    $('#chat-input').placeholder = meeting
      ? '회의 주제를 한 줄로 적어 주세요'
      : '질문을 한 줄로 적어 주세요';
    $('#composer-hint').textContent = meeting
      ? '메시지마다 🤝 회의 n/N 배지가 붙습니다 · 상대 앞에는 “다음 답변을 기다려요.”'
      : '1회 질문은 메타 뮤즈가 한 번 답합니다 · 여러 턴은 🤝 자동 회의';
  }

  /* ── 전송 ──────────────────────────────────────────────────── */
  function withBusy(fn) {
    if (state.busy) return;
    state.busy = true;
    var buttons = $$('.primary-btn, .send-btn');
    buttons.forEach(function (b) { b.disabled = true; });
    fn().catch(function (err) {
      if (err && err.status !== 401) toast(err.message || '전송에 실패했습니다.');
    }).then(function () {
      state.busy = false;
      buttons.forEach(function (b) { b.disabled = false; });
    });
  }

  function submitDirect(event) {
    if (event) event.preventDefault();
    var input = $('#direct-input');
    var text = input.value.trim();
    if (!text) return;
    if (state.preview) { toast('미리보기 모드입니다. 실제 전송은 설정을 채운 뒤 가능합니다.'); return; }

    withBusy(function () {
      return api('/api/muse-chat/send', {
        method: 'POST',
        body: { message: text, target: state.target, meeting_turns: 1 }
      }).then(function (data) {
        input.value = '';
        autoGrow(input);
        if (state.sentIds.indexOf(data.item.id) === -1) state.sentIds.push(data.item.id);
        ss.set(K.sent, JSON.stringify(state.sentIds));
        state.feed.push(data.item);
        renderDirect();
        toast('보냈습니다 · 최대 25초 안에 답변이 표시됩니다');
        startTimer();
        return loadFeed();
      });
    });
  }

  function submitRoom(event) {
    if (event) event.preventDefault();
    var input = $('#chat-input');
    var text = input.value.trim();
    if (!text) return;
    if (state.preview) { toast('미리보기 모드입니다. 실제 전송은 설정을 채운 뒤 가능합니다.'); return; }

    var meeting = state.roomMode === 'meeting';
    var body = {
      message: text,
      target: 'muse',
      meeting_turns: meeting ? state.meetingTurns : 1
    };

    withBusy(function () {
      return api('/api/muse-chat/send', { method: 'POST', body: body }).then(function (data) {
        input.value = '';
        autoGrow(input);
        state.feed.push(data.item);
        renderRoom(true);
        toast(meeting ? '🤝 ' + state.meetingTurns + '턴 회의를 시작했습니다' : '질문을 보냈습니다');
        return loadFeed();
      });
    });
  }

  /* ── 정리 · 되돌리기 (화면에서만) ───────────────────────────── */
  function clearRoom() {
    state.feed.forEach(function (item) { state.hidden.add(item.id); });
    ss.set(K.hidden, JSON.stringify(Array.from(state.hidden)));
    renderRoom();
    $('#btn-restore').hidden = false;
    toast('화면에서만 정리했습니다 · 기록은 그대로입니다');
  }

  function restoreRoom() {
    state.hidden.clear();
    ss.del(K.hidden);
    renderRoom();
    $('#btn-restore').hidden = true;
  }

  /* ── 미리보기(?preview=1) ──────────────────────────────────── */
  function loadPreviewData() {
    return new Promise(function (resolve) {
      if (window.AO_PREVIEW_ITEMS) { resolve(); return; }
      var script = document.createElement('script');
      script.src = './preview-data.js';
      script.onload = function () { resolve(); };
      script.onerror = function () { resolve(); };
      document.head.appendChild(script);
    });
  }

  function startPreview() {
    state.preview = true;
    state.email = 'tagay@naver.com · 미리보기';
    loadPreviewData().then(function () {
      state.feed = Array.isArray(window.AO_PREVIEW_ITEMS) ? window.AO_PREVIEW_ITEMS.slice() : [];
      state.sentIds = state.feed.filter(function (i) { return !i.meeting_id; }).map(function (i) { return i.id; });
      $('#gate').hidden = true;
      $('#app').hidden = false;
      $('#who').textContent = state.email;
      state.tab = PARAMS.get('tab') === 'room' ? 'room' : 'direct';
      state.roomMode = 'meeting';
      setTab(state.tab);
      applyMode();
      $('#composer-hint').textContent = '미리보기 화면입니다 · config.js 의 GOOGLE_CLIENT_ID · RELAY_URL 을 채우면 실제로 전송됩니다.';
    });
  }

  /* ── 이벤트 ────────────────────────────────────────────────── */
  function bindEvents() {
    $$('.tab').forEach(function (btn) {
      btn.addEventListener('click', function () { setTab(btn.dataset.tab); });
    });

    $('#btn-logout').addEventListener('click', function () { logout('로그아웃했습니다.'); });

    $('#target-seg').addEventListener('click', function (event) {
      var btn = event.target.closest ? event.target.closest('.seg-btn') : null;
      if (!btn) return;
      state.target = btn.dataset.target === 'pickle' ? 'pickle' : 'muse';
      ss.set(K.target, state.target);
      $$('#target-seg .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
    });

    $('#direct-form').addEventListener('submit', submitDirect);
    $('#chat-form').addEventListener('submit', submitRoom);

    $('#mode-toggle').addEventListener('click', function (event) {
      var btn = event.target.closest ? event.target.closest('.mode-btn') : null;
      if (!btn) return;
      state.roomMode = btn.dataset.mode === 'meeting' ? 'meeting' : 'single';
      ss.set(K.mode, state.roomMode);
      applyMode();
    });

    $('#meeting-pills').addEventListener('click', function (event) {
      var btn = event.target.closest ? event.target.closest('.pill') : null;
      if (!btn) return;
      state.meetingTurns = Number(btn.dataset.turns) || 4;
      ss.set(K.turns, state.meetingTurns);
      applyMode();
    });

    $('#btn-clear').addEventListener('click', clearRoom);
    $('#btn-restore').addEventListener('click', restoreRoom);

    ['#chat-input', '#direct-input'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('input', function () { autoGrow(el); });
    });

    var chatInput = $('#chat-input');
    chatInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.shiftKey && window.matchMedia('(min-width: 700px)').matches) {
        event.preventDefault();
        $('#chat-form').requestSubmit ? $('#chat-form').requestSubmit() : submitRoom();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick();
    });
    window.addEventListener('focus', throttle(function () { tick(); }, 5000));
  }

  /* ── 시작 ──────────────────────────────────────────────────── */
  function restorePrefs() {
    state.tab = ss.get(K.tab, 'direct') === 'room' ? 'room' : 'direct';

    var target = ss.get(K.target, 'muse');
    state.target = target === 'pickle' ? 'pickle' : 'muse';
    $$('#target-seg .seg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.target === state.target);
    });

    var mode = ss.get(K.mode, 'single');
    state.roomMode = mode === 'meeting' ? 'meeting' : 'single';

    var turns = Number(ss.get(K.turns, '4'));
    state.meetingTurns = [4, 6, 8].indexOf(turns) !== -1 ? turns : 4;

    var sent = ss.json(K.sent, []);
    state.sentIds = Array.isArray(sent) ? sent : [];

    var hidden = ss.json(K.hidden, []);
    state.hidden = new Set(Array.isArray(hidden) ? hidden : []);
    $('#btn-restore').hidden = state.hidden.size === 0;
  }

  function init() {
    bindEvents();
    restorePrefs();

    if (PREVIEW) { startPreview(); return; }

    var missingClient = !CFG.GOOGLE_CLIENT_ID || CFG.GOOGLE_CLIENT_ID.indexOf('PUT_YOUR') !== -1;
    var token = ss.get(K.token);
    state.email = ss.get(K.email, '');

    if (token) {
      showApp();
      return;
    }

    gateNote(missingClient ? 'config.js 의 GOOGLE_CLIENT_ID 를 먼저 채워 주세요.' : '허용된 계정으로만 들어올 수 있습니다.', missingClient);
    if (missingClient) showFallback();
    else loadGsi();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
