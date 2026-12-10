import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, type LucideIcon } from 'lucide-react';
import './CommandPalette.css';

export interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  keywords?: string;
  shortcut?: string;
  group: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: Command[];
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ْ]/g, '') // drop Arabic diacritics so "وصل" matches "وَصْل"
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');

export function CommandPalette({ open, onClose, commands }: CommandPaletteProps): JSX.Element | null {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return commands;
    const terms = q.split(/\s+/);
    return commands.filter((c) => {
      const hay = normalize(`${c.label} ${c.hint ?? ''} ${c.keywords ?? ''}`);
      return terms.every((t) => hay.includes(t));
    });
  }, [commands, query]);

  useEffect(() => {
    setActive((a) => Math.min(a, Math.max(results.length - 1, 0)));
  }, [results.length]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const runAt = (i: number) => {
    const cmd = results[i];
    if (!cmd) return;
    onClose();
    cmd.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % Math.max(results.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a - 1 + results.length) % Math.max(results.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runAt(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  let lastGroup = '';

  return (
    <div className="Cmdk" onMouseDown={onClose}>
      <div
        className="Cmdk-panel"
        role="dialog"
        aria-modal="true"
        aria-label="الانتقال السريع"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="Cmdk-search">
          <Search size={17} aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="اكتب اسم صفحة أو أمر…"
            aria-label="بحث"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>

        <div className="Cmdk-list" ref={listRef} role="listbox">
          {results.length === 0 && <div className="Cmdk-empty">لا توجد نتيجة لـ «{query}»</div>}
          {results.map((cmd, i) => {
            const showGroup = cmd.group !== lastGroup;
            lastGroup = cmd.group;
            const Icon = cmd.icon;
            return (
              <div key={cmd.id}>
                {showGroup && <div className="Cmdk-group">{cmd.group}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  data-index={i}
                  className={`Cmdk-item${i === active ? ' is-active' : ''}`}
                  onMouseMove={() => setActive(i)}
                  onClick={() => runAt(i)}
                >
                  <Icon size={17} className="Cmdk-itemIcon" aria-hidden />
                  <span className="Cmdk-itemLabel">{cmd.label}</span>
                  {cmd.hint && <span className="Cmdk-itemHint">{cmd.hint}</span>}
                  {cmd.shortcut ? <kbd>{cmd.shortcut}</kbd> : i === active ? <CornerDownLeft size={14} className="Cmdk-enter" aria-hidden /> : null}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
