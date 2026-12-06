function copy(language) {
  const en = language === 'en';
  return {
    title: en ? 'Time Anchor Observer' : '时间锚点观测台',
    refresh: en ? 'Refresh' : '刷新观测',
    liveOff: en ? 'Live (5s): Off' : '实时观测 (5s)：关',
    liveOn: en ? 'Live (5s): On' : '实时观测 (5s)：开',
    refreshed: en ? 'Refreshed (read-only)' : '已刷新（纯只读，未修改状态）',
    rollbackPill: en ? 'Clock rollback anomaly' : '时钟回拨异常',
    cfgGap: (m) => (en ? `Gap ≥${m}m` : `长间隔 ≥${m}分`),
    cfgSleep: (h) => (en ? `Routine ${String(h).padStart(2, '0')}:00` : `作息切换 ${String(h).padStart(2, '0')}:00`),
    cfgShort: (on) => (en ? `Short-pace: ${on ? 'On' : 'Off'}` : `短间隔节奏：${on ? '开' : '关'}`),
    lastActiveLabel: en ? 'Last Main-Turn Activity' : '上次主会话活跃',
    lastAnchorLabel: en ? 'Last Emitted Anchor' : '上次注入锚点',
    gapLabel: en ? 'Elapsed Since Active' : '距上次活跃已过',
    piggybackLabel: en ? 'Piggyback Queue' : '搭车队列状态',
    nextTriggerLabel: en ? 'Next Natural Event Preview' : '下一轮模型可见锚点预览',
    never: en ? 'Not recorded yet' : '尚未记录',
    armed: en ? 'Armed (0 extra wake-ups)' : '已挂起等待（0 主动唤醒）',
    idle: en ? 'Not started' : '未启动',
    willEmit: (reason) => (en ? `Will append (${reason})` : `将顺路追加（${reason}）`),
    willSkip: en ? 'Silent (within threshold & same day)' : '静默跳过（未跨日且未达阈值）',
    footer: en
      ? 'Read-only observer: refreshing or live polling here never mutates activity timestamps or Prompt Cache.'
      : '纯只读观测台：打开、刷新或实时走表均不会改写活跃时间戳，也不触发主对话唤醒。',
  };
}

export default {
  panels: {
    observer: {
      mount(ctx) {
        const { ui } = ctx;
        const t = copy(ctx.language);
        const sheet = ui.sheet({ title: t.title });

        const topRow = ui.h('div');
        topRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px';
        const refreshBtn = ui.button(t.refresh, { size: 'sm', variant: 'primary' });
        const liveBtn = ui.button(t.liveOff, { size: 'sm' });
        const statusPill = ui.pill('', 'plain');
        topRow.append(refreshBtn, liveBtn, statusPill);

        const hero = ui.h('div');
        hero.style.cssText = 'padding:12px 14px;border-radius:10px;background:rgba(128,128,128,0.08);border:1px solid var(--border, rgba(128,128,128,0.22));margin-bottom:10px';
        const heroTop = ui.h('div');
        heroTop.style.cssText = 'display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px';
        const clockEl = ui.h('div', '', '--:--:--');
        clockEl.style.cssText = 'font-size:22px;font-weight:700;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:0.5px';
        const routineEl = ui.h('small', '', '');
        routineEl.style.cssText = 'opacity:0.8';
        heroTop.append(clockEl, routineEl);
        const cfgRow = ui.h('div');
        cfgRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
        hero.append(heroTop, cfgRow);

        const previewBox = ui.h('div');
        previewBox.style.cssText = 'padding:10px 12px;border-radius:8px;background:rgba(128,128,128,0.06);border-left:3px solid var(--accent, #3b82f6);margin-bottom:10px';
        const previewHead = ui.h('small', '', t.nextTriggerLabel);
        previewHead.style.cssText = 'display:block;opacity:0.75;margin-bottom:4px';
        const previewBody = ui.h('div', '', '');
        previewBody.style.cssText = 'font-size:13px;line-height:1.5;word-break:break-word';
        previewBox.append(previewHead, previewBody);

        const grid = ui.h('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-bottom:10px';

        const footer = ui.h('small', '', t.footer);
        footer.style.cssText = 'display:block;margin-top:6px;opacity:0.75';

        sheet.body.append(topRow, hero, previewBox, grid, footer);
        ctx.root.append(sheet.el);

        let stateBusy = false;
        let liveTimer = null;

        const addCard = (label, value) => {
          const card = document.createElement('div');
          card.style.cssText = 'padding:8px 10px;border-radius:8px;background:rgba(128,128,128,0.07)';
          const k = ui.h('small', '', label);
          k.style.cssText = 'display:block;opacity:0.72;margin-bottom:2px';
          const v = ui.h('div', '', value);
          v.style.cssText = 'font-weight:600;word-break:break-word';
          card.append(k, v);
          grid.append(card);
        };

        const render = (state) => {
          if (ctx.signal.aborted) return;
          statusPill.textContent = state.rollbackDetected
            ? t.rollbackPill
            : `${state.timezone} · ${state.today}`;
          statusPill.className = `pill ${state.rollbackDetected ? 'off' : 'on'}`;

          clockEl.textContent = `${state.nowText}（${state.weekday}）`;
          routineEl.textContent = state.routineText;
          cfgRow.replaceChildren(
            ui.pill(t.cfgGap(state.gapThresholdMin), 'plain'),
            ui.pill(t.cfgSleep(state.sleepBoundaryHour), 'plain'),
            ui.pill(t.cfgShort(state.shortGapAnchor), state.shortGapAnchor ? 'on' : 'plain'),
          );

          if (state.nextWillEmit && state.nextPreviewText) {
            previewHead.textContent = `${t.nextTriggerLabel} · ${t.willEmit(state.nextReason)}`;
            previewBody.textContent = state.nextPreviewText;
            previewBody.style.opacity = '1';
          } else {
            previewHead.textContent = t.nextTriggerLabel;
            previewBody.textContent = t.willSkip;
            previewBody.style.opacity = '0.72';
          }

          grid.replaceChildren();
          addCard(t.lastActiveLabel, state.lastObservedText || t.never);
          addCard(t.gapLabel, state.gapText || t.never);
          addCard(t.lastAnchorLabel, state.lastAnchorText || t.never);
          addCard(t.piggybackLabel, state.armed ? t.armed : t.idle);
        };

        const loadState = async (notify = false) => {
          if (stateBusy) return;
          stateBusy = true;
          refreshBtn.disabled = true;
          try {
            const state = await ctx.invoke('state', []);
            render(state);
            if (notify && !ctx.signal.aborted) ui.toast(t.refreshed, 'ok');
          } catch (error) {
            if (!ctx.signal.aborted) ui.toast(error instanceof Error ? error.message : String(error), 'bad');
          } finally {
            stateBusy = false;
            refreshBtn.disabled = false;
          }
        };

        const stopLive = () => {
          if (liveTimer !== null) {
            clearInterval(liveTimer);
            liveTimer = null;
          }
          liveBtn.textContent = t.liveOff;
        };

        liveBtn.addEventListener('click', () => {
          if (liveTimer !== null) {
            stopLive();
            return;
          }
          liveBtn.textContent = t.liveOn;
          void loadState(false);
          liveTimer = setInterval(() => void loadState(false), 5000);
        }, { signal: ctx.signal });

        ctx.signal.addEventListener('abort', stopLive, { once: true });
        refreshBtn.addEventListener('click', () => void loadState(true), { signal: ctx.signal });
        void loadState(false);
      },
    },
  },
};
