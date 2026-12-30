/**
 * Static check that frontend API calls hit a route the NestJS backend serves.
 *
 * Backend routes come from @Controller(prefix) + @Get/@Post/... decorators in
 * backend/src/**\/*.controller.ts. Frontend calls are string or template
 * literals passed to .get/.post/.put/.patch/.delete or fetch(). A `${x}`
 * segment matches any one segment; a `${...}` glued to the end of a path (a
 * query string) is dropped. Calls through helper wrappers are not seen, so this
 * is a lower bound.
 */
import * as fs from 'fs';
import * as path from 'path';

export interface Route {
  method: string;
  segs: string[];
}
export interface BrokenCall {
  file: string;
  line: number;
  method: string;
  url: string;
}

function walk(dir: string, accept: (f: string) => boolean, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, accept, out);
    else if (accept(p)) out.push(p);
  }
  return out;
}

const segments = (p: string) =>
  p
    .split('/')
    .filter(Boolean)
    .map((s) => (s.startsWith(':') || s.includes('*') ? '*' : s));

export function backendRoutes(backendSrc: string): Route[] {
  const routes: Route[] = [];
  for (const file of walk(backendSrc, (f) => f.endsWith('.controller.ts'))) {
    const src = fs.readFileSync(file, 'utf8');
    const parts = src.split(/(@Controller\([^)]*\))/);
    let prefix: string | null = null;
    for (const part of parts) {
      if (part.startsWith('@Controller')) {
        const m = part.match(/@Controller\(\s*(?:\{[^}]*path:\s*)?(?:['"`]([^'"`]*)['"`])?/);
        prefix = m?.[1] ?? '';
        continue;
      }
      if (prefix === null) continue;
      const re = /@(Get|Post|Put|Patch|Delete)\(\s*(?:['"`]([^'"`]*)['"`])?/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(part))) {
        routes.push({ method: m[1].toUpperCase(), segs: segments(`${prefix}/${m[2] ?? ''}`) });
      }
    }
  }
  return routes;
}

function served(routes: Route[], method: string, segs: string[]) {
  return routes.some(
    (r) =>
      r.method === method &&
      r.segs.length === segs.length &&
      r.segs.every((s, i) => s === '*' || segs[i] === '*' || s === segs[i]),
  );
}

const CALL = /\.(get|post|put|patch|delete)\s*(?:<[^>()]*(?:<[^>]*>)?[^>()]*>)?\(\s*([`'"])([\s\S]*?)\2/g;
// request('/x', { method: 'PUT', ... }) through any helper (this.request, apiRequest, ...).
const WRAPPED =
  /\b(?!(?:fetch|sessionFetch)\b)\w+\s*(?:<[^>()]*(?:<[^>]*>)?[^>()]*>)?\(\s*([`'"])(\/[^`'"]*|\$\{[^}]*\}\/[^`'"]*)\1\s*,\s*\{[^{}]*?\bmethod:\s*['"](\w+)['"]/g;
// request('/x') / apiRequest('/x') with no options object is a GET.
const WRAPPED_GET =
  /\b(?:request|apiRequest)\s*(?:<[^>()]*(?:<[^>]*>)?[^>()]*>)?\(\s*([`'"])(\/[^`'"]*)\1\s*\)/g;
const FETCH = /[fF]etch\(\s*`([^`]*)`(?:\s*,\s*\{[^}]*?method:\s*['"](\w+)['"])?/g;
const CONST =
  /(?:const|private\s+(?:readonly\s+)?|readonly\s+)\s*(\w+)\s*[:=][^=\n]*?=?\s*(?:`((?:\/|\$\{)[^`]*)`|['"](\/[^'"]*)['"])/g;

/** A base-URL constant reduced to its API path ('' for a bare host). */
function basePath(v: string, consts: Record<string, string>, depth = 0): string {
  if (depth > 3) return '';
  if (v.startsWith('/')) return v;
  // `${process.env.X || 'http://host/api/v1'}` or `${OTHER_CONST}` in front.
  const m = v.match(/^\$\{(?:this\.)?(\w+)[^}]*\}/);
  if (m) {
    const head = consts[m[1]] !== undefined ? basePath(consts[m[1]], consts, depth + 1) : '';
    return head + v.slice(m[0].length);
  }
  const api = v.indexOf('/api/v1');
  return api >= 0 ? v.slice(api) : '';
}

/** The path of a frontend URL literal, or null when it is not an API path. */
export function normalise(url: string, consts: Record<string, string> = {}): string[] | null {
  // A nested template (`${qs ? `?${qs}` : ''}`) cuts the literal short.
  let u = url.replace(/\$\{[^}]*$/, '');
  if (u.startsWith('${')) {
    const m = u.match(/^\$\{(?:this\.)?(\w+)\}/);
    if (m && consts[m[1]] !== undefined) u = basePath(consts[m[1]], consts) + u.slice(m[0].length);
    else u = u.replace(/^\$\{[^}]*(?:API|BASE|api|base|Url|URL)[^}]*\}/, '');
  }
  if (!u.startsWith('/')) return null;
  // The app's own files in public/fonts, not an API call.
  if (u.startsWith('/fonts/')) return null;
  u = u.split('?')[0];
  // `${qs}` glued onto the last segment is a query string, not a path.
  u = u.replace(/([^/])\$\{[^}]*\}$/, '$1');
  // A wrapper that appends a caller-given sub-path can't be checked statically.
  if (/\/\$\{(?:path|subPath|endpoint|url)\}$/.test(u)) return null;
  u = u.replace(/\$\{[^}]*\}/g, '*');
  let segs = u.split('/').filter(Boolean).map((s) => (s.includes('*') ? '*' : s));
  if (segs[0] === 'api' && segs[1] === 'v1') segs = segs.slice(2);
  return segs.length ? segs : null;
}

export function findBrokenCalls(frontendSrc: string, backendSrc: string): BrokenCall[] {
  const routes = backendRoutes(backendSrc);
  const out: BrokenCall[] = [];
  const files = walk(
    frontendSrc,
    (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.includes('__ratchets__'),
  );
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const consts: Record<string, string> = {};
    let m: RegExpExecArray | null;
    CONST.lastIndex = 0;
    while ((m = CONST.exec(src))) consts[m[1]] = m[2] ?? m[3];
    const rel = path.relative(frontendSrc, file);
    const check = (method: string, url: string, index: number) => {
      const segs = normalise(url, consts);
      if (!segs || served(routes, method, segs)) return;
      out.push({ file: rel, line: src.slice(0, index).split('\n').length, method, url });
    };
    CALL.lastIndex = 0;
    while ((m = CALL.exec(src))) check(m[1].toUpperCase(), m[3], m.index);
    WRAPPED.lastIndex = 0;
    while ((m = WRAPPED.exec(src))) check(m[3].toUpperCase(), m[2], m.index);
    WRAPPED_GET.lastIndex = 0;
    while ((m = WRAPPED_GET.exec(src))) check('GET', m[2], m.index);
    FETCH.lastIndex = 0;
    while ((m = FETCH.exec(src))) check((m[2] ?? 'GET').toUpperCase(), m[1], m.index);
  }
  return out;
}
