import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/**
 * Every link written in the code must lead to a page that exists. A link is a
 * path starting with "/" given to router.push/replace, redirect, `href` or
 * `basePath`. A `${...}` part stands for a record's id, so it matches only a
 * [dynamic] folder, never a fixed one.
 */
const SRC = path.resolve(__dirname, '..');
const APP = path.join(SRC, 'app');
const PUBLIC = path.resolve(SRC, '../public');
const HOLE = '\0';

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });

const routes = walk(APP)
  .filter((f) => /[\\/](page|route)\.tsx?$/.test(f))
  .map((f) =>
    path
      .relative(APP, path.dirname(f))
      .split(path.sep)
      .filter((s) => s && !/^\(.*\)$/.test(s)),
  );
const publicFiles = new Set(walk(PUBLIC).map((f) => '/' + path.relative(PUBLIC, f).split(path.sep).join('/')));

function partMatches(folder: string, part: string | undefined): boolean {
  if (part === undefined) return false;
  if (folder === part || folder.startsWith('[')) return true;
  if (!part.includes(HOLE) || part === HOLE) return false;
  const pattern = part.split(HOLE).map((s) => s.replace(/[^\w-]/g, '\\$&')).join('.*');
  return new RegExp(`^${pattern}$`).test(folder);
}

function pageExists(link: string): boolean {
  const parts = link.split('/').slice(1).filter(Boolean);
  if (!parts.length) return true;
  return routes.some((r) =>
    r.at(-1)?.includes('[...')
      ? parts.length >= r.length && r.slice(0, -1).every((s, i) => partMatches(s, parts[i]))
      : r.length === parts.length && r.every((s, i) => partMatches(s, parts[i])),
  );
}

function leadsSomewhere(text: string): boolean {
  const link = text.split(/[?#]/)[0].replace(/\/$/, '');
  if (publicFiles.has(link) || pageExists(link)) return true;
  // `/orders${query}`: the last part may be a query string
  return new RegExp(`[^/]${HOLE}$`).test(link) && pageExists(link.slice(0, -1));
}

function textOf(n: ts.Node): string | null {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => HOLE + s.literal.text).join('');
  return null;
}

function isLink(n: ts.Node): boolean {
  let p = n.parent;
  while (
    ts.isConditionalExpression(p) || ts.isBinaryExpression(p) || ts.isParenthesizedExpression(p) ||
    ts.isJsxExpression(p) || ts.isAsExpression(p) || ts.isArrowFunction(p)
  ) p = p.parent;
  if (ts.isCallExpression(p)) return /(^redirect|[rR]outer\.(push|replace))$/.test(p.expression.getText());
  if (ts.isJsxAttribute(p) || ts.isPropertyAssignment(p)) return ['href', 'basePath'].includes(p.name.getText());
  return false;
}

/** Links whose `${...}` is one of a few fixed page names, checked by hand. */
const FIXED_NAMES = [
  'components/Breadcrumbs.tsx /${…}',
  'components/hr/ComplianceTracking.tsx /hr/compliance/returns/${…}',
  'components/hr/PolicyManagement.tsx /hr/documents/policies/${…}',
];

/** The base of a joined link: '/vendors/' + id. */
const joined = (n: ts.Node) =>
  ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind === ts.SyntaxKind.PlusToken && n.parent.left === n;

test('links lead to pages that exist', () => {
  const broken: string[] = [];
  for (const file of walk(SRC).filter((f) => /\.tsx?$/.test(f) && !/\.(test|spec)\.tsx?$/.test(f))) {
    const source = ts.createSourceFile(
      file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true,
      file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const visit = (n: ts.Node) => {
      const raw = textOf(n);
      if (raw && /^\/[\w\0]/.test(raw) && isLink(n)) {
        const text = joined(n) ? raw + HOLE : raw;
        if (!leadsSomewhere(text)) {
          const name = path.relative(SRC, file).split(path.sep).join('/');
          const shown = text.split(HOLE).join('${…}');
          const line = source.getLineAndCharacterOfPosition(n.getStart()).line + 1;
          if (!FIXED_NAMES.includes(`${name} ${shown}`)) broken.push(`${name}:${line} ${shown}`);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(source);
  }
  expect(broken).toEqual([]);
});
