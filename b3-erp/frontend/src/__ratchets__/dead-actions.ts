/**
 * Finds UI action handlers that only pretend to work: the handler logs to the
 * console or shows a success-style alert, and never calls the backend,
 * navigates, downloads or prints. GAP-23.
 */
import * as fs from 'fs';
import * as path from 'path';

const FAKE =
  /console\.log\(|alert\(\s*[`'"][^`'"]*(success|Downloading|sent|Creating|saved|Sending|Exporting|generated|submitted|coming soon|would|will be)/i;
const REAL =
  /await |\.then\(|Service\.|service\.|apiClient|fetch\(|mutate|router\.push|download|Blob|exportTo|writeFile|window\.open|print\(/;
const HANDLER =
  /(?:const|function)\s+(handle\w+|on\w+)\s*(?:=\s*(?:async\s*)?\([^)]*\)\s*(?::[^=]+)?=>\s*|\([^)]*\)\s*)\{/g;

export interface DeadAction {
  file: string;
  handler: string;
  line: number;
}

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx$/.test(entry.name) && !/\.(spec|test)\.tsx$/.test(entry.name)) out.push(full);
  }
}

export function findDeadActions(srcRoot: string): DeadAction[] {
  const files: string[] = [];
  walk(srcRoot, files);
  const found: DeadAction[] = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    HANDLER.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = HANDLER.exec(text))) {
      let i = m.index + m[0].length;
      let depth = 1;
      while (i < text.length && depth) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}') depth--;
        i++;
      }
      const body = text.slice(m.index + m[0].length, i);
      if (FAKE.test(body) && !REAL.test(body)) {
        found.push({
          file: path.relative(srcRoot, file).split(path.sep).join('/'),
          handler: m[1],
          line: text.slice(0, m.index).split('\n').length,
        });
      }
    }
  }
  return found;
}

const TRIGGER_PARENT =
  /<(Link|DialogTrigger|PopoverTrigger|DropdownMenuTrigger|SheetTrigger|AlertDialogTrigger|TooltipTrigger|CollapsibleTrigger|AccordionTrigger)\b[^>]*>\s*$/;
const HAS_BEHAVIOUR =
  /\bonClick\b|type=["'{]?\s*['"]?submit|\{\.\.\.|asChild|disabled\b|onMouseDown|onPointerDown|form=/;

/**
 * Buttons with no behaviour: no onClick, not a submit button inside a form,
 * not disabled, not a Link / Radix trigger child, no spread props. Such a
 * button renders and does nothing when pressed.
 */
export function findDeadButtons(srcRoot: string): DeadAction[] {
  const files: string[] = [];
  walk(srcRoot, files);
  const found: DeadAction[] = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const forms: Array<[number, number]> = [];
    const formRe = /<form\b/g;
    let f: RegExpExecArray | null;
    while ((f = formRe.exec(text))) {
      const close = text.indexOf('</form>', f.index);
      forms.push([f.index, close === -1 ? text.length : close]);
    }
    const btnRe = /<(button|Button)\b/g;
    let m: RegExpExecArray | null;
    while ((m = btnRe.exec(text))) {
      let i = m.index + m[0].length;
      let depth = 0;
      while (i < text.length) {
        const ch = text[i];
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
        else if (ch === '>' && depth === 0) break;
        i++;
      }
      const tag = text.slice(m.index, i);
      if (HAS_BEHAVIOUR.test(tag)) continue;
      if (TRIGGER_PARENT.test(text.slice(Math.max(0, m.index - 300), m.index))) continue;
      if (forms.some(([a, b]) => a < m!.index && m!.index < b)) continue;
      const close = text.indexOf(`</${m[1]}>`, i);
      const label = text
        .slice(i + 1, close === -1 ? i + 200 : Math.min(close, i + 400))
        .replace(/<[^>]+>|\{[^}]*\}|\s+/g, ' ')
        .trim()
        .slice(0, 40);
      found.push({
        file: path.relative(srcRoot, file).split(path.sep).join('/'),
        handler: `<${m[1]}> ${label}`,
        line: text.slice(0, m.index).split('\n').length,
      });
    }
  }
  return found;
}

export function countByFile(actions: DeadAction[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const a of actions) counts[a.file] = (counts[a.file] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}
