import { ArrowRight, Sparkles } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PAGES } from './site/content';
import { SiteLayout } from './site/SiteChrome';

/**
 * Página 404 propia. Vercel la sirve como dist/404.html (prerenderizada por
 * scripts/prerender.mjs) con estado HTTP 404 para cualquier URL que no exista,
 * en vez de la portada con 200 («soft 404», que Google castiga). En la app
 * también es la ruta comodín. No se indexa.
 */

export const NOT_FOUND_TITLE = 'Página no encontrada — BackOffice';

export default function NotFound() {
  useEffect(() => {
    document.title = NOT_FOUND_TITLE;
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    const before = robots.content;
    robots.content = 'noindex, follow';
    const r = robots;
    return () => {
      r.content = before;
    };
  }, []);

  const solutions = PAGES.filter((p) => p.kind === 'solucion' || p.kind === 'herramienta');

  return (
    <SiteLayout>
      <section className="mx-auto max-w-6xl px-4 pb-20 pt-14 md:px-6 md:pt-20">
        <p className="kicker mb-4">Error 404</p>
        <h1 className="display text-[clamp(2.6rem,8vw,5.6rem)] leading-[0.92]">
          Esta página <span className="serif-accent text-[0.8em] normal-case">no existe.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-ink-2">
          Puede que el enlace esté mal escrito o que la página se haya movido. Desde aquí puedes seguir:
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/" className="inline-flex items-center gap-2 bg-ink px-6 py-3.5 text-sm font-semibold uppercase tracking-[0.08em] text-bone shadow-[6px_6px_0_0_rgba(31,122,61,0.9)] transition-transform hover:-translate-y-0.5">
            Ir al inicio <ArrowRight size={16} />
          </Link>
          <Link to="/registro" className="inline-flex items-center gap-2 border-2 border-ink bg-paper px-6 py-3 text-sm font-semibold uppercase tracking-[0.08em] hover:bg-bone-2">
            <Sparkles size={16} /> Crea tu cuenta
          </Link>
        </div>
        <nav aria-label="Páginas sugeridas" className="mt-14 max-w-3xl">
          <p className="kicker mb-3">Lo más visitado</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {solutions.map((p) => (
              <li key={p.path}>
                <Link to={p.path} className="group flex items-center justify-between gap-3 border-2 border-ink bg-paper px-4 py-3 font-semibold hover:shadow-[4px_4px_0_0_rgba(26,26,26,0.9)]">
                  {p.nav} <ArrowRight size={15} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
            <li>
              <Link to="/contacto" className="group flex items-center justify-between gap-3 border-2 border-ink bg-paper px-4 py-3 font-semibold hover:shadow-[4px_4px_0_0_rgba(26,26,26,0.9)]">
                Contacto <ArrowRight size={15} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          </ul>
        </nav>
      </section>
    </SiteLayout>
  );
}
