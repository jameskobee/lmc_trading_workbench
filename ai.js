(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var CFG = window.WB_CLOUD_CONFIG || {};
  var cloud = null;
  var state = {
    provider: 'workbuddy', model: '', models: [], history: [],
    conversationId: '', controller: null, generating: false, custom: {}
  };
  var SYSTEM = '你是「工作台」里的研究助手，帮助用户理解交易模式、量化指标、选股结果与交易计划推演。'
    + '只依据用户提供的上下文与已知通用金融常识回答；不要编造实时行情、席位或个股数据，不要给出确定性的买卖指令，'
    + '涉及投资判断时提示风险并说明仅为研究用途、不构成投资建议。回答用简体中文，简洁、有条理。';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function status(msg, tone) {
    var el = $('#aiStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'ai-status' + (tone ? ' ' + tone : '');
  }
  function initCloud() {
    try {
      if (!window.WorkBuddyCloud || !window.WorkBuddyCloud.createWorkBuddyCloud) return false;
      if (!CFG.endpoint || !CFG.publishableKey) return false;
      // 初始化只使用公开配置下发的 endpoint / publishableKey，web 应用同时传 oauthRelayBaseUrl。
      cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
        endpoint: CFG.endpoint,
        oauthRelayBaseUrl: CFG.oauthRelayBaseUrl,
        publishableKey: CFG.publishableKey
      });
      return true;
    } catch (e) { return false; }
  }
  function loadModels() {
    var sel = $('#aiModel');
    if (!sel) return;
    if (!cloud) {
      sel.innerHTML = '<option value="">SDK 未加载 · 可用自定义接口</option>';
      return;
    }
    cloud.llm.models.list().then(function (list) {
      state.models = (list || []).filter(function (m) { return m && m.disabled !== true; });
      var ids = state.models.map(function (m) { return m.id; });
      if (!ids.length) {
        sel.innerHTML = '<option value="">暂无可用模型</option>';
        status('该应用当前没有开放的模型，可在 WorkBuddy 控制台添加后重试。', 'warn');
        return;
      }
      sel.innerHTML = ids.map(function (id) {
        var m = state.models.filter(function (x) { return x.id === id; })[0];
        return '<option value="' + esc(id) + '">' + esc((m && m.name) || id) + '</option>';
      }).join('');
      state.model = ids[0];
      status('WorkBuddy 接口已就绪 · ' + ids.length + ' 个可选模型', 'ok');
    }).catch(function (e) { status('模型列表加载失败：' + errText(e), 'warn'); });
  }
  function errText(e) {
    if (!e) return '未知错误';
    if (e.error && e.error.message) return e.error.message;
    return e.message || String(e);
  }
  function errCode(e) { return (e && e.error && e.error.code) || ''; }
  function friendlyError(e) {
    var c = errCode(e);
    if (c === 'capability_disabled') return '该应用的模型能力未开启，请在 WorkBuddy 中开启后重试。';
    if (c === 'login_required') return '当前访问模式要求登录后使用，请先登录再重试。';
    if (c === 'model_not_granted') return '所选模型未对该应用开放，请换一个模型。';
    if (c.indexOf('quota_') === 0) return '额度或频率受限，请稍后再试。';
    if (c.indexOf('auth_') === 0) return '云端校验未通过：本地预览域名与已发布域名不一致时会出现此提示；发布后使用，或切到自定义接口。';
    if (c.indexOf('gateway_') === 0 || c.indexOf('model_') === 0) return '模型服务暂时不可用，可点重新生成再试。';
    if (c.indexOf('request_') === 0) return '请求参数不匹配，请检查模型与输入。';
    return '对话失败：' + errText(e);
  }

  function contextText() {
    var bits = [];
    try {
      var mid = window.AnbeiSmart && window.AnbeiSmart.currentMode;
      var m = (window.WB_MODES || []).filter(function (x) { return x.id === mid; })[0];
      if (m) {
        var vc = (window.AnbeiSmart && window.AnbeiSmart.currentView) || '';
        var v = (m.views || []).filter(function (x) { return x.id === vc; })[0];
        bits.push('当前选股模式：' + m.name + (v ? ' · 视角「' + v.name + '」' : '') + '（' + (m.desc || '') + '）');
      }
      bits.push('综合分口径：彼岸模式总分 total_score（全站唯一，前端不重算）；分数只决定观察优先级，不是买入信号');
      if (window.WB_NODES) bits.push('进出场节点：由 WB_NODES 判定退出/落袋、可试错、持有观察、待确认；主观盘中节点需人工确认');
      var cyc = ((window.KPL_INSIGHTS || {}).cycle || {}).current || {};
      if (cyc.phase) bits.push('市场情绪阶段：' + cyc.phase + '，情绪分 ' + cyc.score);
      var pl = window.WorkbenchPlan && window.WorkbenchPlan.state;
      if (pl && pl.code && pl.s) bits.push('当前查看个股：' + pl.s.name + '（' + pl.code.toUpperCase() + '），快照价 ' + pl.s.price);
      var scope = window.AnbeiSmart && window.AnbeiSmart.custom;
      if (scope && scope.theme) bits.push('当前筛选范围：' + scope.themeType + '「' + scope.theme + '」');
    } catch (e) {}
    return bits.length ? '[工作台上下文]\n' + bits.join('\n') + '\n\n' : '';
  }
  function addMsg(role, text) {
    var box = $('#aiMessages');
    var div = document.createElement('div');
    div.className = 'ai-msg ' + role;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }
  function setGenerating(v) {
    state.generating = v;
    $('#aiSend').disabled = v;
    $('#aiStop').hidden = !v;
  }
  function newConversation() {
    state.history = [];
    state.conversationId = 'wb-chat-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    try { localStorage.setItem('wb-ai-conversation', state.conversationId); } catch (e) {}
    $('#aiMessages').innerHTML = '<div class="ai-welcome">已开始新对话。可以问模式规则、某个指标的口径，或让 AI 结合上下文解读当前个股的交易计划。</div>';
    status('新对话已创建', '');
  }
  function cleanInput(s) {
    // 用户输入只作为 user 消息内容，不参与 system 指令；做长度与空白约束。
    return String(s || '').trim().slice(0, 2000);
  }
  async function sendWorkBuddy(text) {
    var model = $('#aiModel').value || state.model;
    if (!model) { status('请先选择模型。', 'warn'); return; }
    var messages = [{ role: 'system', content: SYSTEM }].concat(state.history, [{ role: 'user', content: text }]);
    var controller = new AbortController();
    state.controller = controller;
    var out = addMsg('ai', '');
    var full = '';
    await (async function () {
      for await (var chunk of cloud.llm.chat.completions.create({
        model: model, messages: messages, stream: true,
        stream_options: { include_usage: true },
        conversationId: state.conversationId, signal: controller.signal
      })) {
        var d = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
        if (d && d.content) { full += d.content; out.textContent = full; $('#aiMessages').scrollTop = $('#aiMessages').scrollHeight; }
      }
    })();
    return full;
  }
  async function sendCustom(text) {
    var c = state.custom;
    if (!c.baseUrl || !c.model) { status('请先填写并保存自定义接口地址与模型名。', 'warn'); return ''; }
    var messages = [{ role: 'system', content: SYSTEM }].concat(state.history, [{ role: 'user', content: text }]);
    var controller = new AbortController();
    state.controller = controller;
    var out = addMsg('ai', ''), full = '';
    var headers = { 'Content-Type': 'application/json' };
    if (c.apiKey) headers.Authorization = 'Bearer ' + c.apiKey;
    var resp = await fetch(c.baseUrl, {
      method: 'POST', headers: headers, signal: controller.signal,
      body: JSON.stringify({ model: c.model, messages: messages, stream: true })
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status + ' ' + (await resp.text()).slice(0, 120));
    var reader = resp.body.getReader(), dec = new TextDecoder(), buf = '';
    while (true) {
      var r = await reader.read();
      if (r.done) break;
      buf += dec.decode(r.value, { stream: true });
      var lines = buf.split('\n'); buf = lines.pop();
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line.indexOf('data:') !== 0) continue;
        var data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          var j = JSON.parse(data);
          var d = j.choices && j.choices[0] && j.choices[0].delta;
          if (d && d.content) { full += d.content; out.textContent = full; $('#aiMessages').scrollTop = $('#aiMessages').scrollHeight; }
        } catch (e) {}
      }
    }
    return full;
  }
  async function send() {
    if (state.generating) return;
    var raw = cleanInput($('#aiInput').value);
    if (!raw) return;
    var text = contextText() + raw;
    addMsg('user', raw);
    $('#aiInput').value = '';
    setGenerating(true);
    status('正在生成…', '');
    try {
      var answer = state.provider === 'custom' ? await sendCustom(text) : await sendWorkBuddy(text);
      if (answer) {
        state.history.push({ role: 'user', content: text }, { role: 'assistant', content: answer });
        if (state.history.length > 20) state.history = state.history.slice(-20);
        status('已完成', 'ok');
      } else status('未返回内容，可重试或切换接口。', 'warn');
    } catch (e) {
      if (e && e.name === 'AbortError') status('已停止生成。', '');
      else {
        var code = errCode(e);
        status((state.provider === 'custom' ? ('自定义接口失败：' + errText(e)) : friendlyError(e)) +
          (code ? '（错误码：' + code + '）' : ''), 'warn');
      }
    } finally { setGenerating(false); state.controller = null; }
  }

  function loadCustom() {
    try { state.custom = JSON.parse(localStorage.getItem('wb-ai-custom') || '{}') || {}; } catch (e) { state.custom = {}; }
    $('#aiBaseUrl').value = state.custom.baseUrl || '';
    $('#aiApiKey').value = state.custom.apiKey || '';
    $('#aiCustomModel').value = state.custom.model || '';
  }
  function init() {
    var btn = $('#aiBtn');
    if (btn) btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 15a3 3 0 0 1-3 3H8l-4 3V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3Z"/><path d="M8 9h8M8 12h5"/></svg>';
    function open() { $('#aiPanel').classList.add('open'); $('#aiPanel').setAttribute('aria-hidden', 'false'); }
    function close() { $('#aiPanel').classList.remove('open'); $('#aiPanel').setAttribute('aria-hidden', 'true'); }
    if (btn) btn.onclick = open;
    Array.prototype.slice.call(document.querySelectorAll('[data-ai-close]')).forEach(function (b) { b.onclick = close; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    loadCustom();
    try { state.conversationId = localStorage.getItem('wb-ai-conversation') || ''; } catch (e) {}
    if (!state.conversationId) newConversation();
    else $('#aiMessages').innerHTML = '<div class="ai-welcome">继续上次对话；点「新对话」可清空上下文。</div>';
    var ok = initCloud();
    if (!ok) status('WorkBuddy SDK 未加载完成，可切到自定义接口或刷新页面重试。', 'warn');
    else loadModels();
    $('#aiProvider').onchange = function () {
      state.provider = $('#aiProvider').value;
      $('#aiCustomCfg').hidden = state.provider !== 'custom';
      $('#aiModel').disabled = state.provider === 'custom';
      status(state.provider === 'custom' ? '自定义接口模式：请填写地址与模型名' : 'WorkBuddy 免密钥接口', '');
    };
    $('#aiSaveCfg').onclick = function () {
      state.custom = { baseUrl: $('#aiBaseUrl').value.trim(), apiKey: $('#aiApiKey').value.trim(), model: $('#aiCustomModel').value.trim() };
      try { localStorage.setItem('wb-ai-custom', JSON.stringify(state.custom)); } catch (e) {}
      status('自定义接口配置已保存在本机浏览器。', 'ok');
    };
    $('#aiClear').onclick = newConversation;
    $('#aiSend').onclick = send;
    $('#aiStop').onclick = function () { if (state.controller) state.controller.abort(); };
    $('#aiInput').onkeydown = function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    };
  }
  init();
  window.WorkbenchAI = { send: send, state: state, newConversation: newConversation };
})();
