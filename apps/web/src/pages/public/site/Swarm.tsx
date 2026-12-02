import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * «Enjambre»: la portada se arma sola, como si varios agentes de IA la
 * construyeran en un editor de diseño.
 *
 * - Hero (al abrir): cuatro agentes dibujan cada bloque arrastrando de una
 *   esquina a la opuesta, cada uno desde una esquina distinta. Es todo CSS
 *   (styles.css, «Enjambre»): arranca con el primer pintado del HTML
 *   prerenderizado y React lo hidrata tal cual. Las animaciones usan fill
 *   «backwards»: si no corren (o con «reducir movimiento») se ve normal.
 * - Al bajar (useScrollBuild): cada bloque que entra en pantalla lo arma un
 *   agente libre. Los contenedores se dibujan arrastrando un rectángulo con
 *   tiradores y medidas desde una esquina al azar; los títulos se escriben
 *   chicos y se estiran a su tamaño; los párrafos se escriben línea por línea.
 *
 * Solo se reproduce una vez por carga de página: si la persona vuelve a la
 * portada navegando dentro del sitio, no se repite.
 */

export type Agent = 'ventas' | 'atencion' | 'citas' | 'cobros';

const LABEL: Record<Agent, string> = {
  ventas: 'Agente · Ventas',
  atencion: 'Agente · Atención',
  citas: 'Agente · Citas',
  cobros: 'Agente · Cobros',
};

const ARROW =
  '<svg class="bld-arrow" width="18" height="20" viewBox="0 0 18 20" fill="none"><path d="M1.5 1.5v15.2l4.1-3.9 2.7 6 3-1.3-2.7-5.9h5.7L1.5 1.5Z" fill="#1a1a1a" stroke="#f1eeea" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const IBEAM =
  '<svg class="bld-ibeam" width="12" height="22" viewBox="0 0 12 22" fill="none"><path d="M2 1.5h3l1 1 1-1h3M6 2.5v17M2 20.5h3l1-1 1 1h3" stroke="#f1eeea" stroke-width="3.4" stroke-linecap="round"/><path d="M2 1.5h3l1 1 1-1h3M6 2.5v17M2 20.5h3l1-1 1 1h3" stroke="#1a1a1a" stroke-width="1.6" stroke-linecap="round"/></svg>';

let played = false;

/** true solo en el primer montaje de la portada (el que hidrata el HTML prerenderizado). */
export function useSwarm(): boolean {
  const [on] = useState(() => !played);
  useEffect(() => {
    played = true;
  }, []);
  return on;
}

function Cursor({ agent }: { agent: Agent }) {
  return (
    <span className={`sw-cursor sw-${agent}`} aria-hidden>
      <svg width="18" height="20" viewBox="0 0 18 20" fill="none">
        <path d="M1.5 1.5v15.2l4.1-3.9 2.7 6 3-1.3-2.7-5.9h5.7L1.5 1.5Z" fill="#1a1a1a" stroke="#f1eeea" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <span className="sw-tag">{LABEL[agent]}</span>
    </span>
  );
}

/**
 * Una pieza del hero que dibuja un agente. Sin enjambre devuelve el hijo tal
 * cual (mismo DOM que antes del efecto).
 */
export function SwarmPiece({ on, agent, className = '', children }: { on: boolean; agent: Agent; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Medidas del bloque para la etiqueta «W × H» del rectángulo de selección
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const r = el.getBoundingClientRect();
    el.dataset.size = `${Math.round(r.width)} × ${Math.round(r.height)}`;
  }, [on]);
  if (!on) return <>{children}</>;
  return (
    <div ref={ref} className={`sw-piece sw-${agent} ${className}`}>
      <div className="sw-fill">{children}</div>
      <Cursor agent={agent} />
    </div>
  );
}

/** Aviso abajo a la izquierda: «4 agentes armando la página» → «Listo». */
export function SwarmStatus({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <div className="sw-status" aria-hidden>
      <span className="sw-status-work"><i className="sw-dot" /> 4 agentes armando la página…</span>
      <span className="sw-status-done">✓ Listo · así trabaja BackOffice</span>
    </div>
  );
}

/* ─── Construcción al bajar ──────────────────────────────────────────────
 * Lo que está debajo de la pantalla al cargar queda «por armar» (invisible:
 * nadie lo ve todavía). Cuando un bloque entra en pantalla, un agente libre
 * lo construye. Hasta 4 agentes a la vez, que entran desde cualquier borde o
 * aparecen en cualquier punto, y eligen bloques al azar entre los pendientes.
 * Si ninguno llega a tiempo (bajó muy rápido), el bloque aparece solo.
 * Solo en el navegador y sin «reducir movimiento»: el HTML prerenderizado
 * (y Google) trae todo visible.
 */

const AGENTS: Agent[] = ['ventas', 'atencion', 'citas', 'cobros'];
/** Bloques que se arman, dentro de cada <section> de la portada (menos el hero) */
const ITEMS = [
  '.kicker', 'h2', 'h2 + p', '.mb-8 > p', 'article', 'ol > li', 'details', 'a.group',
  '.grid > p', '.grid > div', '.grid > form', '[role="radiogroup"]', '.flex-wrap > span', 'section .flex-wrap > a',
].join(',');
const MAX_AGENTS = 4;
const GIVE_UP_MS = 5500;
const EASE = 'cubic-bezier(0.45, 0, 0.25, 1)';

interface Bot { el: HTMLElement; agent: Agent; x: number; y: number; busy: boolean; leaving: boolean; idle?: number }
interface Box { x: number; y: number; w: number; h: number }

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ¿Es texto suelto (se escribe) o un contenedor (se dibuja)? */
function isText(el: HTMLElement) {
  if (!/^(H2|P)$/.test(el.tagName)) return false;
  const cs = getComputedStyle(el);
  return cs.borderTopStyle === 'none' && (cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent');
}

export function useScrollBuild(on: boolean) {
  useEffect(() => {
    if (!on || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const main = document.getElementById('contenido');
    if (!main) return;

    // Candidatos: bloques que quedan enteros debajo de la pantalla
    const all = Array.from(main.querySelectorAll<HTMLElement>(`section:not(.sw-hero) :is(${ITEMS})`));
    const items = all.filter((el) => !all.some((o) => o !== el && o.contains(el)) && el.getBoundingClientRect().top > window.innerHeight);
    if (!items.length) return;
    items.forEach((el) => el.classList.add('bld-wait'));

    const layer = document.createElement('div');
    layer.className = 'bld-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    const fit = () => { layer.style.height = `${document.documentElement.scrollHeight}px`; };
    fit();

    const queue: HTMLElement[] = [];
    const pending = new Set<HTMLElement>();
    const bots: Bot[] = [];
    const timers = new Set<number>();
    let next = Math.floor(Math.random() * AGENTS.length);
    let alive = true;
    const later = (fn: () => void, ms: number) => {
      const t = window.setTimeout(() => { timers.delete(t); if (alive) fn(); }, ms);
      timers.add(t);
    };
    const vw = () => document.documentElement.clientWidth;

    const box = (el: HTMLElement): Box => {
      const r = el.getBoundingClientRect();
      return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
    };

    function add(cls: string, style: Partial<CSSStyleDeclaration> = {}, agent?: Agent) {
      const d = document.createElement('div');
      d.className = agent ? `${cls} sw-${agent}` : cls;
      Object.assign(d.style, style);
      layer.appendChild(d);
      return d;
    }
    const fadeOut = (d: HTMLElement, wait = 0) => later(() => { d.classList.add('bld-fade'); later(() => d.remove(), 450); }, wait);

    function move(bot: Bot, x: number, y: number, ms: number, easing = EASE) {
      const from = `translate(${bot.x}px, ${bot.y}px)`;
      const to = `translate(${x}px, ${y}px)`;
      bot.x = x;
      bot.y = y;
      bot.el.style.transform = to;
      bot.el.classList.toggle('bld-flip', x > vw() - 190);
      return bot.el.animate([{ transform: from }, { transform: to }], { duration: ms, easing }).finished.then(() => undefined, () => undefined);
    }
    const travel = (bot: Bot, x: number, y: number) => move(bot, x, y, Math.max(380, Math.min(800, Math.hypot(x - bot.x, y - bot.y) * 0.75)));

    function spawn(): Bot {
      const agent = AGENTS[next++ % AGENTS.length];
      const el = document.createElement('div');
      el.className = `bld-cursor sw-${agent}`;
      el.innerHTML = `${ARROW}${IBEAM}<span class="sw-tag">${LABEL[agent]}</span>`;
      layer.appendChild(el);
      // Entra por cualquier borde... o aparece en cualquier punto de la pantalla
      const w = vw();
      const top = window.scrollY;
      const h = window.innerHeight;
      const side = Math.floor(Math.random() * 5);
      const [x, y] =
        side === 0 ? [-40, top + rand(0.1, 0.9) * h]
        : side === 1 ? [w + 10, top + rand(0.1, 0.9) * h]
        : side === 2 ? [rand(0.1, 0.9) * w, top - 30]
        : side === 3 ? [rand(0.1, 0.9) * w, top + h + 10]
        : [rand(0.15, 0.85) * w, top + rand(0.2, 0.8) * h];
      const bot: Bot = { el, agent, x, y, busy: false, leaving: false };
      el.style.transform = `translate(${x}px, ${y}px)`;
      if (side === 4) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
      bots.push(bot);
      return bot;
    }

    function retire(bot: Bot) {
      bot.leaving = true;
      const w = vw();
      bot.el.classList.add('bld-hide');
      void move(bot, bot.x + (bot.x > w / 2 ? 120 : -120), bot.y + rand(-90, 40), 600).then(() => {
        bot.el.remove();
        const i = bots.indexOf(bot);
        if (i >= 0) bots.splice(i, 1);
      });
    }

    /** Aparece solo (sin agente) */
    function reveal(el: HTMLElement) {
      pending.delete(el);
      el.classList.remove('bld-wait');
      el.classList.add('bld-in');
      el.addEventListener('animationend', () => el.classList.remove('bld-in'), { once: true });
    }
    function claim(el: HTMLElement) {
      pending.delete(el);
      el.classList.remove('bld-wait');
    }

    /** Rectángulo de selección con medidas que crece desde una esquina */
    function selection(bot: Bot, b: Box, corner: number, ms: number) {
      const sel = add('bld-sel', {}, bot.agent);
      const size = document.createElement('span');
      size.className = 'bld-size';
      sel.appendChild(size);
      const right = corner === 1 || corner === 2;
      const bottom = corner === 2 || corner === 3;
      const t0 = performance.now();
      return new Promise<HTMLElement>((done) => {
        const frame = () => {
          if (!alive) return done(sel);
          const k = Math.min(1, (performance.now() - t0) / ms);
          const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
          const w = b.w * e;
          const h = b.h * e;
          Object.assign(sel.style, {
            left: `${right ? b.x + b.w - w : b.x}px`,
            top: `${bottom ? b.y + b.h - h : b.y}px`,
            width: `${w}px`,
            height: `${h}px`,
          });
          size.textContent = `${Math.round(w)} × ${Math.round(h)}`;
          if (k < 1) requestAnimationFrame(frame);
          else done(sel);
        };
        requestAnimationFrame(frame);
      });
    }

    /** Guía roja de alineación por un borde del bloque */
    function guide(b: Box) {
      const vertical = Math.random() < 0.6;
      const g = vertical
        ? add('bld-guide', { left: `${b.x}px`, top: `${window.scrollY}px`, width: '1px', height: `${window.innerHeight}px` })
        : add('bld-guide', { left: '0px', top: `${b.y}px`, width: '100%', height: '1px' });
      fadeOut(g, 380);
    }

    /** Contenedor: lo dibuja arrastrando de una esquina al azar a la opuesta */
    async function drawBox(bot: Bot, el: HTMLElement) {
      const b = box(el);
      const corner = Math.floor(Math.random() * 4); // 0 arriba-izq · 1 arriba-der · 2 abajo-der · 3 abajo-izq
      const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
      const [sx, sy] = pts[corner];
      const [ex, ey] = pts[(corner + 2) % 4];
      bot.el.classList.remove('bld-text');
      await travel(bot, sx, sy);
      if (!alive || !pending.has(el)) return;
      claim(el);
      bot.el.classList.add('bld-press');
      const ms = Math.round(rand(560, 760));
      const clip0 = ['inset(0 100% 100% 0)', 'inset(0 0 100% 100%)', 'inset(100% 0 0 100%)', 'inset(100% 100% 0 0)'][corner];
      el.animate([{ clipPath: clip0, opacity: 0.25 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], { duration: ms, easing: 'ease-in-out' });
      const [sel] = await Promise.all([selection(bot, b, corner, ms), move(bot, ex, ey, ms, 'ease-in-out')]);
      bot.el.classList.remove('bld-press');
      if (Math.random() < 0.55) guide(b);
      el.classList.add('bld-kids');
      later(() => el.classList.remove('bld-kids'), 900);
      fadeOut(sel, 260);
    }

    /** Título: se escribe chico y se estira desde su esquina hasta su tamaño */
    async function typeTitle(bot: Bot, el: HTMLElement) {
      const b = box(el);
      const small = rand(0.42, 0.55);
      bot.el.classList.add('bld-text');
      await travel(bot, b.x + 4, b.y + Math.min(b.h, 40) * small * 0.6);
      if (!alive || !pending.has(el)) return;
      claim(el);
      const chars = Math.max(6, Math.min(36, (el.textContent ?? '').trim().length));
      const typeMs = Math.round(Math.min(900, chars * 26));
      const typing = el.animate(
        [
          { transform: `scale(${small})`, transformOrigin: '0 0', clipPath: 'inset(0 100% 0 0)' },
          { transform: `scale(${small})`, transformOrigin: '0 0', clipPath: 'inset(0 0 0 0)' },
        ],
        { duration: typeMs, easing: `steps(${chars})`, fill: 'forwards' },
      );
      await move(bot, b.x + b.w * small, bot.y, typeMs, `steps(${chars})`);
      await typing.finished.catch(() => undefined);
      if (!alive) return;
      // Agarra la esquina y lo estira
      bot.el.classList.remove('bld-text');
      const sb: Box = { x: b.x, y: b.y, w: b.w * small, h: b.h * small };
      await move(bot, sb.x + sb.w, sb.y + sb.h, 220);
      bot.el.classList.add('bld-press');
      const ms = Math.round(rand(420, 560));
      typing.cancel();
      el.animate([{ transform: `scale(${small})`, transformOrigin: '0 0' }, { transform: 'scale(1)', transformOrigin: '0 0' }], { duration: ms, easing: 'ease-in-out' });
      const sel = add('bld-sel', { left: `${b.x}px`, top: `${b.y}px`, width: `${sb.w}px`, height: `${sb.h}px` }, bot.agent);
      const size = document.createElement('span');
      size.className = 'bld-size';
      size.textContent = `${Math.round(b.w)} × ${Math.round(b.h)}`;
      sel.appendChild(size);
      sel.animate([{ width: `${sb.w}px`, height: `${sb.h}px` }, { width: `${b.w}px`, height: `${b.h}px` }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
      await move(bot, b.x + b.w, b.y + b.h, ms, 'ease-in-out');
      bot.el.classList.remove('bld-press');
      if (Math.random() < 0.5) guide(b);
      fadeOut(sel, 220);
    }

    /** Párrafo o línea corta: se escribe línea por línea con el cursor de texto */
    async function typeLines(bot: Bot, el: HTMLElement) {
      const b = box(el);
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 22;
      const lines = Math.max(1, Math.round(b.h / lh));
      bot.el.classList.add('bld-text');
      await travel(bot, b.x + 2, b.y + lh * 0.5);
      if (!alive || !pending.has(el)) return;
      claim(el);
      const per = Math.max(110, Math.min(320, 900 / lines));
      const keys: Keyframe[] = [];
      for (let i = 0; i <= lines; i++) keys.push({ clipPath: `inset(0 0 ${Math.max(0, b.h - i * lh)}px 0)`, offset: i / lines });
      el.animate(keys, { duration: per * lines, easing: 'linear' });
      for (let i = 0; i < lines && alive; i++) {
        const y = b.y + lh * (i + 0.5);
        if (i > 0) await move(bot, b.x + 2, y, 60);
        await move(bot, b.x + b.w * (i === lines - 1 ? rand(0.35, 0.9) : rand(0.85, 1)), y, per - 60, 'linear');
      }
      bot.el.classList.remove('bld-text');
    }

    function take(bot: Bot): HTMLElement | undefined {
      // Uno al azar entre los primeros pendientes, prefiriendo los cercanos
      const open = queue.filter((el) => pending.has(el));
      queue.length = 0;
      queue.push(...open);
      if (!open.length) return undefined;
      const scored = open.slice(0, 5).map((el) => {
        const b = box(el);
        return { el, d: Math.hypot(b.x - bot.x, b.y - bot.y) * rand(0.6, 1.4) };
      });
      scored.sort((a, z) => a.d - z.d);
      const el = (Math.random() < 0.7 ? scored[0] : pick(scored)).el;
      queue.splice(queue.indexOf(el), 1);
      return el;
    }

    async function work(bot: Bot) {
      bot.busy = true;
      window.clearTimeout(bot.idle);
      if (Math.random() < 0.5) await sleep(rand(0, 260)); // no arrancan todos a la vez
      let el: HTMLElement | undefined;
      while (alive && (el = take(bot))) {
        const text = isText(el);
        if (text && el.tagName === 'H2') await typeTitle(bot, el);
        else if (text) await typeLines(bot, el);
        else await drawBox(bot, el);
      }
      bot.busy = false;
      if (!alive) return;
      bot.idle = window.setTimeout(() => { if (alive && !bot.busy) retire(bot); }, rand(500, 1100));
    }

    function dispatch() {
      // Un agente por cada ~2 bloques pendientes, hasta 4
      const open = queue.filter((el) => pending.has(el)).length;
      const want = Math.min(MAX_AGENTS, Math.max(1, Math.ceil(open / 2)));
      for (const bot of bots) if (!bot.busy && !bot.leaving) void work(bot);
      while (bots.filter((b) => !b.leaving).length < want) void work(spawn());
    }

    const io = new IntersectionObserver(
      (entries) => {
        const fresh = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
        if (!fresh.length) return;
        fit();
        fresh.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        for (const el of fresh) {
          io.unobserve(el);
          queue.push(el);
          pending.add(el);
          later(() => { if (pending.has(el)) reveal(el); }, GIVE_UP_MS);
        }
        dispatch();
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.15 },
    );
    items.forEach((el) => io.observe(el));

    // Imprimir o salir: todo visible
    const revealAll = () => items.forEach((el) => el.classList.remove('bld-wait'));
    window.addEventListener('beforeprint', revealAll);

    return () => {
      alive = false;
      io.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      bots.forEach((b) => window.clearTimeout(b.idle));
      window.removeEventListener('beforeprint', revealAll);
      revealAll();
      layer.remove();
    };
  }, [on]);
}
