/**
 * ECOSISTEMA ACT - Sub-App: Despejar la maraña (Enredo Mental)
 * Flujo ligero en 3 momentos:
 * 1. Descargar la maraña (vaciado libre)
 * 2. Extraer 1-3 hilos clave (defusión por externalización)
 * 3. Releer con aire (inmediato o tras unos minutos, sin ruido visual)
 */

class MentalTangleApp {
  static STEPS = [
    { step: 1, label: '1. Descargar' },
    { step: 2, label: '2. Extraer' },
    { step: 3, label: '3. Releer' }
  ];

  static MAX_THREADS = 3;

  constructor() {
    this.currentStep = 1;
    this.totalSteps = MentalTangleApp.STEPS.length;
    this.draftBrainDump = '';
    this.draftThreads = [''];
    this.showIdeas = false;
    this.activeTangleId = null;
    this.openValueThreadId = null;
    this.openDeriveThreadId = null;

    this.starterIdeas = [
      'Pienso en una cosa pendiente, me salta otra y acabo con mil frentes abiertos',
      'Siento saturación en la cabeza y no sé qué emoción pesa más ni por dónde empezar',
      'Llevo rato dando vueltas a varias conversaciones o decisiones mezcladas'
    ];

    this.fallbackValues = [
      'Autocuidado',
      'Calma',
      'Honestidad',
      'Dignidad',
      'Límites',
      'Presencia'
    ];
  }

  init() {
    this.onEnterView();
  }

  onEnterView() {
    const tangles = window.stateManager?.getMentalTangles?.() || [];
    const resting = tangles.find(
      (t) => t && t.status === 'resting' && Array.isArray(t.threads) && t.threads.some((thr) => thr.status !== 'released')
    );
    if (resting) {
      this.activeTangleId = resting.id;
      this.currentStep = 3;
    } else {
      this.activeTangleId = null;
      this.currentStep = 1;
    }
    this.openValueThreadId = null;
    this.openDeriveThreadId = null;
    this.render();
    this.bindEvents();
  }

  startNewTangle() {
    this.currentStep = 1;
    this.draftBrainDump = '';
    this.draftThreads = [''];
    this.showIdeas = false;
    this.activeTangleId = null;
    this.openValueThreadId = null;
    this.openDeriveThreadId = null;
    window.KhoraUI?.prepareTypeformTransition?.('mental-tangle-view');
    this.render();
    window.KhoraUI?.animateTypeformTransition?.('mental-tangle-view', 3, 1, this.totalSteps);
    this.bindEvents();
    window.KhoraUtils?.scrollToTop?.();
  }

  setStep(step) {
    if (step < 1 || step > this.totalSteps) return;
    if (step === 3 && !this.getActiveTangle()) return;
    const prevStep = this.currentStep;
    this.currentStep = step;
    this.openValueThreadId = null;
    this.openDeriveThreadId = null;
    window.KhoraUI?.prepareTypeformTransition?.('mental-tangle-view');
    this.render();
    window.KhoraUI?.animateTypeformTransition?.('mental-tangle-view', prevStep, step, this.totalSteps);
    this.bindEvents();
    window.KhoraUtils?.scrollToTop?.();
  }

  getActiveTangle() {
    const tangles = window.stateManager?.getMentalTangles?.() || [];
    if (!this.activeTangleId) return null;
    return tangles.find((t) => t.id === this.activeTangleId) || null;
  }

  getAvailableValues() {
    const profileValues = window.stateManager?.getProfile?.()?.coreValues || [];
    const custom = profileValues
      .map((pv) => (pv.domain ? String(pv.domain).trim() : ''))
      .filter(Boolean);
    return Array.from(new Set([...custom, ...this.fallbackValues])).slice(0, 8);
  }

  render() {
    const container = document.getElementById('mental-tangle-view');
    if (!container) return;

    let stepHtml = '';
    let footerHtml = '';
    switch (this.currentStep) {
      case 1:
        stepHtml = this.renderStep1();
        footerHtml = `
          <button type="button" class="btn-secondary" disabled>Atrás</button>
          <button type="button" class="btn-primary" id="btn-tangle-next-1">
            Extraer 1–3 hilos
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
        `;
        break;
      case 2:
        stepHtml = this.renderStep2();
        footerHtml = `
          <button type="button" class="btn-secondary" id="btn-tangle-prev-2">← Atrás</button>
          <button type="button" class="btn-primary" id="btn-tangle-save-2">
            Mirar con aire
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
        `;
        break;
      case 3:
        stepHtml = this.renderStep3();
        footerHtml = this.getActiveTangle()
          ? `
            <button type="button" class="btn-secondary" id="btn-tangle-new">Nuevo vaciado</button>
            <button type="button" class="btn-primary" id="btn-tangle-rest">Dejar reposar</button>
          `
          : `<button type="button" class="btn-primary" id="btn-tangle-new">Empezar vaciado</button>`;
        break;
    }

    const tangles = window.stateManager?.getMentalTangles?.() || [];
    const showRecent = this.currentStep === 1 && tangles.length > 0;

    container.innerHTML = `
      ${window.KhoraUI.renderTypeformShell({
        currentStep: this.currentStep,
        totalSteps: this.totalSteps,
        steps: MentalTangleApp.STEPS,
        navAriaLabel: 'Pasos de Despejar la maraña',
        helpTopic: 'mental-tangle',
        bodyId: 'mental-tangle-body',
        stepHtml,
        footerHtml
      })}

      ${showRecent ? this.renderRecentTangles(tangles) : ''}
    `;
  }

  renderRecentTangles(tangles) {
    const esc = window.KhoraUtils.escapeHtml;
    return `
      <div class="card mt-4" style="max-width: 660px; margin-left: auto; margin-right: auto;">
        <div class="card-header" style="margin-bottom: 10px;">
          <div class="title-with-help">
            <h3 class="card-title" style="font-size: 1rem; margin: 0;">Hilos guardados recientemente</h3>
          </div>
        </div>
        <div class="tangle-recent-list">
          ${tangles.slice(0, 3).map((entry) => {
            const threads = Array.isArray(entry.threads) ? entry.threads : [];
            const activeCount = threads.filter((t) => t.status !== 'released').length;
            const dateStr = new Date(entry.timestamp).toLocaleDateString('es-ES');
            return `
              <button type="button" class="tangle-recent-item" data-open-tangle="${esc(entry.id)}">
                <div class="tangle-recent-meta">
                  <span class="history-tag">${threads.length} ${threads.length === 1 ? 'hilo' : 'hilos'}</span>
                  ${activeCount > 0 ? `<span class="tangle-pill-muted">${activeCount} ${activeCount === 1 ? 'por mirar' : 'por mirar'}</span>` : ''}
                  ${window.stateManager?.isExampleItem?.(entry) ? '<span class="badge example-item-badge">Ejemplo guía</span>' : ''}
                  <span class="history-date" style="margin-left: auto;">${esc(dateStr)}</span>
                </div>
                <div class="tangle-recent-threads">
                  ${threads.map((t) => `<span class="tangle-recent-thread-chip">${esc(t.label)}</span>`).join('')}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  renderStep1() {
    const esc = window.KhoraUtils.escapeHtml;
    return `
      <div class="act-step-header">
        <h3 class="act-step-question">¿Qué se está cruzando ahora mismo en tu cabeza?</h3>
        <p class="tangle-step-lead">Suéltalo aquí sin orden ni filtro. No hace falta resolverlo ni clasificarlo todavía.</p>
      </div>

      <div class="form-group">
        <textarea id="tangle-brain-dump" class="form-textarea" rows="6" style="min-height: 140px;"
          placeholder="Escribe todo lo que te está haciendo ruido ahora mismo, tal como salga…">${esc(this.draftBrainDump)}</textarea>
        <div style="margin-top: 8px;">
          <button type="button" class="btn-inline-link" id="btn-tangle-toggle-ideas" style="font-size: 0.8rem;">
            ${this.showIdeas ? 'Ocultar ideas' : '¿Te cuesta empezar? Ver ideas'}
          </button>
          ${this.showIdeas ? `
            <div class="quick-chips-row" style="margin-top: 8px;">
              ${this.starterIdeas.map((idea) => `
                <button type="button" class="quick-fill-chip" data-tangle-idea="${esc(idea)}">
                  ${esc(idea)}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  renderStep2() {
    const esc = window.KhoraUtils.escapeHtml;
    const canAddMore = this.draftThreads.length < MentalTangleApp.MAX_THREADS;

    return `
      <div class="act-step-header">
        <h3 class="act-step-question">¿Cuáles son los 1–3 hilos principales aquí?</h3>
        <p class="tangle-step-lead">Condensa el ruido en pocos hilos nombrables para mirarlos desde fuera. No es una lista de tareas.</p>
      </div>

      <details class="tangle-raw-ref">
        <summary>Ver lo que has descargado</summary>
        <div class="tangle-raw-ref-body">${esc(this.draftBrainDump)}</div>
      </details>

      <div class="tangle-threads-editor">
        ${this.draftThreads.map((val, idx) => `
          <div class="tangle-thread-input-row">
            <span class="tangle-thread-index" aria-hidden="true">${idx + 1}</span>
            <input type="text"
              class="form-input tangle-thread-input"
              data-tangle-thread-idx="${idx}"
              maxlength="120"
              value="${esc(val)}"
              placeholder="Ej: Responder a ese mensaje sin culpa…">
            ${this.draftThreads.length > 1 ? `
              <button type="button" class="btn-icon-subtle tangle-remove-thread" data-remove-thread="${idx}" aria-label="Quitar hilo">×</button>
            ` : ''}
          </div>
        `).join('')}

        ${canAddMore ? `
          <button type="button" class="btn-inline-link" id="btn-tangle-add-thread" style="margin-top: 6px; font-size: 0.85rem;">
            + Añadir otro hilo (máx. 3)
          </button>
        ` : ''}
      </div>
    `;
  }

  renderStep3() {
    const esc = window.KhoraUtils.escapeHtml;
    const tangle = this.getActiveTangle();
    if (!tangle) {
      return `
        <div class="act-step-header">
          <h3 class="act-step-question">No hay hilos activos ahora</h3>
        </div>
      `;
    }

    const availableValues = this.getAvailableValues();
    const threads = Array.isArray(tangle.threads) ? tangle.threads : [];

    return `
      <div class="act-step-header">
        <h3 class="act-step-question">Tus hilos con aire</h3>
        <p class="tangle-step-lead">Míralos desde fuera sin prisa. Puedes dejar alguno en pausa consciente, conectarlo con un valor o llevarlo a otra herramienta.</p>
      </div>

      <div class="tangle-review-list">
        ${threads.map((thr) => {
          const isPaused = thr.status === 'paused';
          const isDerived = thr.status === 'derived';
          const isReleased = thr.status === 'released';
          const isValueOpen = this.openValueThreadId === thr.id;
          const isDeriveOpen = this.openDeriveThreadId === thr.id;

          let statusBadge = '';
          if (isPaused) {
            statusBadge = '<span class="tangle-status-pill is-paused">En pausa consciente · por mirar en calma</span>';
          } else if (isDerived) {
            const destLabel = thr.derivedTo === 'act-space'
              ? 'Espacio ACT'
              : thr.derivedTo === 'compass'
                ? 'Brújula'
                : 'Cuaderno de Terapia';
            statusBadge = `<span class="tangle-status-pill is-derived">Llevado a ${esc(destLabel)}</span>`;
          } else if (isReleased) {
            statusBadge = '<span class="tangle-status-pill is-released">Ya no pesa</span>';
          }

          return `
            <div class="tangle-thread-card ${isReleased ? 'is-released' : ''} ${isPaused ? 'is-paused' : ''}">
              <div class="tangle-thread-card-top">
                <div class="tangle-thread-label">${esc(thr.label)}</div>
                <div class="tangle-thread-badges">
                  ${statusBadge}
                  ${thr.valueRef ? `<span class="tangle-value-pill">Valor: ${esc(thr.valueRef)}</span>` : ''}
                </div>
              </div>

              <div class="tangle-thread-actions">
                <button type="button" class="tangle-action-chip ${isPaused ? 'active' : ''}" data-tangle-action="pause" data-thread-id="${esc(thr.id)}">
                  ${isPaused ? 'Quitar pausa' : 'Pausa consciente'}
                </button>
                <button type="button" class="tangle-action-chip ${isValueOpen ? 'active' : ''}" data-tangle-action="value" data-thread-id="${esc(thr.id)}">
                  Conectar valor
                </button>
                <button type="button" class="tangle-action-chip ${isDeriveOpen ? 'active' : ''}" data-tangle-action="derive" data-thread-id="${esc(thr.id)}">
                  Derivar a…
                </button>
                <button type="button" class="tangle-action-chip ${isReleased ? 'active' : ''}" data-tangle-action="release" data-thread-id="${esc(thr.id)}">
                  ${isReleased ? 'Reabrir' : 'Ya no pesa'}
                </button>
              </div>

              ${isValueOpen ? `
                <div class="tangle-inline-drawer">
                  <div class="tangle-drawer-title">¿Desde qué valor quieres mirar este hilo?</div>
                  <div class="quick-chips-row">
                    ${availableValues.map((val) => `
                      <button type="button" class="quick-fill-chip ${thr.valueRef === val ? 'active' : ''}"
                        data-pick-value="${esc(val)}" data-thread-id="${esc(thr.id)}">
                        ${esc(val)}
                      </button>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              ${isDeriveOpen ? `
                <div class="tangle-inline-drawer">
                  <div class="tangle-drawer-title">¿Dónde encaja mejor mirar este hilo?</div>
                  <div class="tangle-derive-options">
                    <button type="button" class="tangle-derive-btn" data-derive-target="act-space" data-thread-id="${esc(thr.id)}">
                      <strong>Espacio ACT</strong>
                      <span>Si hay una emoción intensa que atravesar</span>
                    </button>
                    <button type="button" class="tangle-derive-btn" data-derive-target="compass" data-thread-id="${esc(thr.id)}">
                      <strong>Brújula de Valores</strong>
                      <span>Si hay una duda o límite por decidir</span>
                    </button>
                    <button type="button" class="tangle-derive-btn" data-derive-target="therapy" data-thread-id="${esc(thr.id)}">
                      <strong>Cuaderno de Terapia</strong>
                      <span>Para guardarlo y reflexionar en calma</span>
                    </button>
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${tangle.brainDump ? `
        <details class="tangle-raw-disclosure">
          <summary>Ver vaciado original (plegado)</summary>
          <div class="tangle-raw-disclosure-body">${esc(tangle.brainDump)}</div>
        </details>
      ` : ''}
    `;
  }

  bindEvents() {
    window.KhoraUtils?.bindGotoStep?.('mental-tangle-view', (s) => this.setStep(s));

    const dumpEl = document.getElementById('tangle-brain-dump');
    if (dumpEl) {
      dumpEl.addEventListener('input', () => {
        this.draftBrainDump = dumpEl.value;
      });
    }

    document.getElementById('btn-tangle-toggle-ideas')?.addEventListener('click', () => {
      this.showIdeas = !this.showIdeas;
      this.render();
      this.bindEvents();
    });

    document.querySelectorAll('[data-tangle-idea]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idea = btn.dataset.tangleIdea || '';
        this.draftBrainDump = this.draftBrainDump
          ? `${this.draftBrainDump.trim()}\n${idea}`
          : idea;
        this.render();
        this.bindEvents();
      });
    });

    document.getElementById('btn-tangle-next-1')?.addEventListener('click', () => {
      const dumpEl = document.getElementById('tangle-brain-dump');
      const text = (dumpEl?.value ?? this.draftBrainDump).trim();
      if (!text) {
        window.KhoraUI?.showInlineHint?.(dumpEl, 'Escribe unas líneas primero para sacar la maraña fuera.');
        return;
      }
      this.draftBrainDump = text;
      if (!this.draftThreads.length) this.draftThreads = [''];
      this.setStep(2);
    });

    document.querySelectorAll('.tangle-thread-input').forEach((input) => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.tangleThreadIdx);
        if (!Number.isNaN(idx)) {
          this.draftThreads[idx] = input.value;
        }
      });
    });

    document.getElementById('btn-tangle-add-thread')?.addEventListener('click', () => {
      if (this.draftThreads.length < MentalTangleApp.MAX_THREADS) {
        this.draftThreads.push('');
        this.render();
        this.bindEvents();
      }
    });

    document.querySelectorAll('[data-remove-thread]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeThread);
        if (this.draftThreads.length > 1 && !Number.isNaN(idx)) {
          this.draftThreads.splice(idx, 1);
          this.render();
          this.bindEvents();
        }
      });
    });

    document.getElementById('btn-tangle-prev-2')?.addEventListener('click', () => {
      this.setStep(1);
    });

    document.getElementById('btn-tangle-save-2')?.addEventListener('click', () => {
      const cleaned = this.draftThreads
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .slice(0, MentalTangleApp.MAX_THREADS);
      if (cleaned.length === 0) {
        const firstInput = document.querySelector('.tangle-thread-input');
        window.KhoraUI?.showInlineHint?.(firstInput, 'Nombra al menos 1 hilo principal para verlo con perspectiva.');
        return;
      }
      const saved = window.stateManager.addMentalTangle({
        brainDump: this.draftBrainDump,
        threads: cleaned,
        status: 'resting'
      });
      this.activeTangleId = saved.id;
      this.setStep(3);
    });

    document.querySelectorAll('[data-open-tangle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTangleId = btn.dataset.openTangle;
        this.setStep(3);
      });
    });

    document.querySelectorAll('[data-tangle-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.tangleAction;
        const threadId = btn.dataset.threadId;
        this.handleThreadAction(action, threadId);
      });
    });

    document.querySelectorAll('[data-pick-value]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.pickValue || '';
        const threadId = btn.dataset.threadId;
        this.updateThread(threadId, { valueRef: val });
        this.openValueThreadId = null;
        this.render();
        this.bindEvents();
      });
    });

    document.querySelectorAll('[data-derive-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.deriveTarget;
        const threadId = btn.dataset.threadId;
        this.deriveThread(threadId, target);
      });
    });

    document.getElementById('btn-tangle-rest')?.addEventListener('click', () => {
      const tangle = this.getActiveTangle();
      if (tangle) {
        window.stateManager.updateMentalTangle(tangle.id, { status: 'resting' });
      }
      window.app?.showToast?.('Hilos guardados para releer con calma cuando quieras.');
      window.app?.navigate?.('home');
    });

    document.getElementById('btn-tangle-new')?.addEventListener('click', () => {
      this.startNewTangle();
    });

    if (window.KhoraSwipe && window.app) {
      const viewEl = document.getElementById('mental-tangle-view');
      const bodyEl = document.getElementById('mental-tangle-body');
      window.KhoraSwipe.bind(viewEl, {
        contentEl: bodyEl,
        canSwipeNext: () => false,
        canSwipePrev: () => this.currentStep > 1 && this.currentStep < 3,
        onNext: () => {},
        onPrev: () => {
          if (this.currentStep === 2) this.setStep(1);
        }
      });
    }
  }

  updateThread(threadId, patch) {
    const tangle = this.getActiveTangle();
    if (!tangle) return;
    const threads = (tangle.threads || []).map((thr) =>
      thr.id === threadId ? { ...thr, ...patch, updatedAt: Date.now() } : thr
    );
    window.stateManager.updateMentalTangle(tangle.id, { threads });
  }

  handleThreadAction(action, threadId) {
    const tangle = this.getActiveTangle();
    if (!tangle) return;
    const thr = (tangle.threads || []).find((t) => t.id === threadId);
    if (!thr) return;

    if (action === 'pause') {
      const nextStatus = thr.status === 'paused' ? 'active' : 'paused';
      this.updateThread(threadId, { status: nextStatus });
      this.openValueThreadId = null;
      this.openDeriveThreadId = null;
      this.render();
      this.bindEvents();
    } else if (action === 'release') {
      const nextStatus = thr.status === 'released' ? 'active' : 'released';
      this.updateThread(threadId, { status: nextStatus });
      this.openValueThreadId = null;
      this.openDeriveThreadId = null;
      this.render();
      this.bindEvents();
    } else if (action === 'value') {
      this.openDeriveThreadId = null;
      this.openValueThreadId = this.openValueThreadId === threadId ? null : threadId;
      this.render();
      this.bindEvents();
    } else if (action === 'derive') {
      this.openValueThreadId = null;
      this.openDeriveThreadId = this.openDeriveThreadId === threadId ? null : threadId;
      this.render();
      this.bindEvents();
    }
  }

  deriveThread(threadId, target) {
    const tangle = this.getActiveTangle();
    if (!tangle) return;
    const thr = (tangle.threads || []).find((t) => t.id === threadId);
    if (!thr) return;

    this.updateThread(threadId, { status: 'derived', derivedTo: target });
    this.openDeriveThreadId = null;

    if (target === 'compass') {
      if (window.brujulaValoresApp?.formData) {
        window.brujulaValoresApp.reset?.();
        window.brujulaValoresApp.formData.situation = thr.label;
        if (thr.valueRef) {
          window.brujulaValoresApp.formData.selectedValue = thr.valueRef;
        }
      }
      window.app?.navigate?.('compass');
    } else if (target === 'act-space') {
      if (window.espacioActApp?.formData) {
        window.espacioActApp.resetForm?.();
        window.espacioActApp.formData.thought = thr.label;
      }
      window.app?.navigate?.('act-space');
    } else if (target === 'therapy') {
      window.stateManager?.addTherapyReflection?.({
        context: 'General',
        type: 'Reflexión en frío',
        text: thr.label,
        valueRef: thr.valueRef || ''
      });
      window.app?.showToast?.('Hilo guardado en tu Cuaderno de Terapia.');
      window.app?.navigate?.('therapy');
    }
  }
}

window.mentalTangleApp = new MentalTangleApp();
