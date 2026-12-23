import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

/**
 * The text a table cell shows, read from its React nodes. Sorting, filtering
 * and exporting use it, so it has to work for rows that are not on screen.
 *
 * Blocks inside a cell (a name above a code, say) come out on separate lines.
 * A component's output can't be seen without rendering it, so for those the
 * usual text props are read (label, status, value, ...). A cell can always say
 * what it stands for with `data-value`.
 */

const BLOCK = new Set(['div', 'p', 'li', 'ul', 'ol', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'dt', 'dd']);
const SKIP = new Set(['svg', 'script', 'style', 'img', 'progress']);
const TEXT_PROPS = ['text', 'label', 'title', 'status', 'value', 'name', 'amount', 'date', 'count', 'priority', 'type'];

type Props = Record<string, unknown> & { children?: ReactNode };

function isPlain(value: unknown): value is string | number {
  return typeof value === 'string' || typeof value === 'number';
}

/** "in_progress" -> "In progress"; ordinary text is left alone. */
function readable(text: string): string {
  if (!/^[a-z0-9]+(_[a-z0-9]+)*$|^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(text)) return text;
  const words = text.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function walk(node: ReactNode, out: string[]): void {
  Children.forEach(node, (child) => {
    if (isPlain(child)) {
      out.push(String(child));
      return;
    }
    if (!isValidElement(child)) return;
    const el = child as ReactElement<Props>;
    const { type, props } = el;

    if (props['data-value'] !== undefined) {
      out.push(String(props['data-value'] ?? ''));
      return;
    }
    if (typeof type === 'string') {
      if (SKIP.has(type) || props['aria-hidden'] === true || props['aria-hidden'] === 'true') return;
      if (type === 'input') {
        if (props.type === 'checkbox' || props.type === 'radio') return;
        out.push(String(props.value ?? props.defaultValue ?? ''));
        return;
      }
      if (type === 'select' || type === 'textarea') {
        out.push(String(props.value ?? props.defaultValue ?? ''));
        return;
      }
      const block = BLOCK.has(type);
      if (block) out.push('\n');
      walk(props.children, out);
      if (block) out.push('\n');
      return;
    }
    if (props.children !== undefined && props.children !== null && typeof props.children !== 'function') {
      walk(props.children, out);
      return;
    }
    for (const key of TEXT_PROPS) {
      if (isPlain(props[key])) {
        out.push(readable(String(props[key])));
        return;
      }
    }
  });
}

/** The cell's lines, top to bottom, with blank ones dropped. */
export function nodeLines(node: ReactNode): string[] {
  const out: string[] = [];
  walk(node, out);
  return out
    .join('')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** All of the cell's text on one line. */
export function nodeText(node: ReactNode): string {
  return nodeLines(node).join(' · ');
}
