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

export function countByFile(actions: DeadAction[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const a of actions) counts[a.file] = (counts[a.file] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}
