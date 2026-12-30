(function (global) {
  let ctx = null;
  let reqCounter = 0;
  const pendingRequests = new Map();
  const initHandlers = [];
  const participantsHandlers = [];
  const netHandlers = new Map();

  function callApi(method, args) {
    return new Promise((resolve, reject) => {
      const requestId = 'req_' + ++reqCounter + '_' + Date.now();
      pendingRequests.set(requestId, { resolve, reject });
      window.parent.postMessage(
        {
          type: 'MINIAPP_API_CALL',
          payload: { requestId, method, args: args || {} },
        },
        '*'
      );
    });
  }

  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'MINIAPP_INIT') {
      ctx = msg.payload;
      initHandlers.forEach((fn) => fn(ctx));
    } else if (msg.type === 'MINIAPP_PARTICIPANTS') {
      if (ctx) {
        ctx.participants = msg.payload.participants;
      }
      participantsHandlers.forEach((fn) => fn(msg.payload));
    } else if (msg.type === 'MINIAPP_NET_EVENT') {
      const { event: evName, data, fromStudentId } = msg.payload;
      const list = netHandlers.get(evName) || [];
      list.forEach((fn) => fn(data, fromStudentId));
    } else if (msg.type === 'MINIAPP_API_RESPONSE') {
      const { requestId, ok, data, error } = msg.payload;
      const p = pendingRequests.get(requestId);
      if (p) {
        pendingRequests.delete(requestId);
        if (ok) p.resolve(data);
        else p.reject(new Error(error || 'API call failed'));
      }
    }
  });

  const MiniappSDK = {
    ready(gameId, role) {
      const params = new URLSearchParams(window.location.search);
      window.parent.postMessage(
        {
          type: 'MINIAPP_READY',
          payload: {
            gameId: gameId || 'unknown',
            role: role || params.get('role') || 'player',
          },
        },
        '*'
      );
    },
    getContext() {
      return ctx;
    },
    onInit(fn) {
      initHandlers.push(fn);
      if (ctx) fn(ctx);
    },
    onParticipants(fn) {
      participantsHandlers.push(fn);
    },
    net: {
      broadcast(event, data) {
        window.parent.postMessage(
          { type: 'MINIAPP_NET_SEND', payload: { target: 'broadcast', event, data } },
          '*'
        );
      },
      sendToTeacher(event, data) {
        window.parent.postMessage(
          { type: 'MINIAPP_NET_SEND', payload: { target: 'teacher', event, data } },
          '*'
        );
      },
      sendToStage(event, data) {
        window.parent.postMessage(
          { type: 'MINIAPP_NET_SEND', payload: { target: 'stage', event, data } },
          '*'
        );
      },
      sendToPlayer(studentId, event, data) {
        window.parent.postMessage(
          {
            type: 'MINIAPP_NET_SEND',
            payload: { target: 'player', targetStudentId: studentId, event, data },
          },
          '*'
        );
      },
      on(event, fn) {
        if (!netHandlers.has(event)) netHandlers.set(event, []);
        netHandlers.get(event).push(fn);
      },
    },
    storage: {
      async get(key) {
        const res = await callApi('storage.get', { key });
        return res ? res.value : null;
      },
      async set(key, value) {
        return callApi('storage.set', { key, value });
      },
    },
    sql: {
      exec(sql, params) {
        return callApi('sql.exec', { sql, params: params || [] });
      },
      async query(sql, params) {
        const res = await callApi('sql.query', { sql, params: params || [] });
        return res ? res.rows : [];
      },
    },
    host: {
      addPoints(studentId, deltaPoints, reason) {
        return callApi('host.addPoints', { studentId, deltaPoints, reason });
      },
      grantAchievement(studentId, title, badge) {
        return callApi('host.grantAchievement', { studentId, title, badge });
      },
      writeHistoryLog(title, payload) {
        return callApi('host.writeHistoryLog', { title, payload });
      },
      setPlayerStatus(studentId, statusLabel) {
        return callApi('host.setPlayerStatus', { studentId, statusLabel });
      },
    },
    sound: {
      play(name) {
        if (global.LHVSound && typeof global.LHVSound.play === 'function') {
          global.LHVSound.play(name);
        }
      },
      setMuted(isMuted) {
        if (global.LHVSound && typeof global.LHVSound.setMuted === 'function') {
          global.LHVSound.setMuted(isMuted);
        }
      },
    },
  };

  global.MiniappSDK = MiniappSDK;
})(window);
