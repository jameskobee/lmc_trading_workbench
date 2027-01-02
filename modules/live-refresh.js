const WBRefresh = (() => {
  function active() {
    return !document.hidden && (!window.frameElement || window.frameElement.getClientRects().length > 0);
  }
  function request(url, options) {
    return fetch(url, {...options, cache:'no-store', signal:AbortSignal.timeout(9000)});
  }
  function start(tasks) {
    const jobs = tasks.map(([seconds, fn]) => {
      let pending = false;
      async function run() {
        if (!active() || pending) return;
        pending = true;
        try { await fn(); }
        catch (error) { console.warn(fn.name, error.message); }
        finally { pending = false; }
      }
      setInterval(run, seconds * 1000);
      return run;
    });
    const refresh = () => jobs.forEach(run => run());
    document.addEventListener('visibilitychange', refresh);
    for (const event of ['online','wb-refresh','pageshow']) window.addEventListener(event, refresh);
    window.addEventListener('message', e => {
      if (e.source === window.parent && e.data?.type === 'wb-refresh') refresh();
    });
    refresh();
  }
  function note(id, text) {
    const el = document.getElementById(id);
    let label = document.getElementById(id+'Stamp');
    if (!label) {
      label = document.createElement('div');
      label.id = id+'Stamp';
      label.style.cssText='font-size:11px;opacity:.8;padding:4px 10px;line-height:1.5';
      el.before(label);
    }
    label.textContent = text;
  }
  return {request, start, note};
})();
