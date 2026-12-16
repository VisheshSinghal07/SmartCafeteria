import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

interface SelectProps {
  label?: string;
  hint?: string;
  className?: string;
  disabled?: boolean;
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  'aria-label'?: string;
  title?: string;
  /** <option> elements, as with a native select. */
  children: React.ReactNode;
}

const text = (node: React.ReactNode): string =>
  React.Children.toArray(node).map(child => (typeof child === 'string' || typeof child === 'number' ? String(child) : '')).join('');

/** A drop-down that matches the rest of the panel; the browser's own list can't be styled. */
export const Select: React.FC<SelectProps> = ({ label, hint, className, disabled, value, onChange, children, ...rest }) => {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<React.CSSProperties>({});

  const options = React.Children.toArray(children)
    .filter((c): c is React.ReactElement<{ value?: string | number; children?: React.ReactNode }> => React.isValidElement(c))
    .map(c => ({ value: String(c.props.value ?? text(c.props.children)), label: text(c.props.children) }));
  const selected = options.find(o => o.value === value);

  const show = () => {
    setActive(Math.max(0, options.findIndex(o => o.value === value)));
    setOpen(true);
  };
  const choose = (next: string) => {
    setOpen(false);
    if (next !== value) onChange({ target: { value: next } });
  };

  // Drawn on top of the page so tables and dialogs can't clip it; opens upwards near the bottom edge.
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const r = trigger.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const up = below < 220 && r.top > below;
    setPlace({
      left: Math.min(r.left, window.innerWidth - Math.max(r.width, 180) - 8),
      minWidth: Math.max(r.width, 180),
      maxHeight: Math.min(288, up ? r.top - 12 : below),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onScroll = (e: Event) => !list.current?.contains(e.target as Node) && close();
    const onPointer = (e: Event) => !list.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node) && close();
    window.addEventListener('resize', close);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === 'Tab') return setOpen(false);
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    // Escape closes the list only, not a dialog around it.
    e.stopPropagation();
    if (e.key === 'ArrowDown') setActive(i => Math.min(i + 1, options.length - 1));
    else if (e.key === 'ArrowUp') setActive(i => Math.max(i - 1, 0));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(options.length - 1);
    else if (e.key === 'Escape') setOpen(false);
    else if (options[active]) choose(options[active].value);
  };

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className="block text-[13px] font-medium text-ink mb-1.5">
          {label}
        </label>
      )}
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={rest['aria-label']}
        title={rest.title}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={cn(
          'h-10 w-full flex items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface pl-3 pr-2.5 text-sm text-ink text-left',
          'transition-colors hover:bg-canvas focus:outline-none focus-visible:border-ink focus-visible:ring-1 focus-visible:ring-ink',
          'disabled:bg-sunken disabled:text-ink-3 disabled:cursor-not-allowed',
          open && 'border-ink',
          className
        )}
      >
        <span className="truncate">{selected?.label ?? 'Choose'}</span>
        <ChevronDown className={cn('w-4 h-4 shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      {hint && <p className="text-xs text-ink-3 mt-1.5">{hint}</p>}
      {open &&
        createPortal(
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            style={place}
            onMouseDown={e => e.preventDefault()}
            className="fixed z-[100] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
          >
            {options.map((option, i) => (
              <li
                key={option.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={option.value === value}
                onClick={() => choose(option.value)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  'flex items-center justify-between gap-4 rounded-lg px-2.5 h-9 text-sm cursor-pointer whitespace-nowrap',
                  i === active ? 'bg-sunken text-ink' : 'text-ink-2',
                  option.value === value && 'font-medium text-ink'
                )}
              >
                {option.label}
                {option.value === value && <Check className="w-4 h-4" />}
              </li>
            ))}
          </ul>,
          document.body
        )}
    </div>
  );
};
