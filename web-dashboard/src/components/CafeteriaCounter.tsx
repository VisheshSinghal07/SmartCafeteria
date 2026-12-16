import { useRef, useState } from 'react';
import { Banknote, ChevronRight, CreditCard, Minus, Plus, Printer, QrCode, Search } from 'lucide-react';
import { formatCurrency, getErrorMessage, humanize } from '../lib/utils';
import { cafeteriaService } from '../services/cafeteria.service';
import { CounterPaymentMethod, MenuCategory, MenuItem, Order } from '../types';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Input, Textarea } from './ui/Field';
import { Modal } from './ui/Modal';
import { toast } from './ui/Toast';

const paymentOptions = [
  { value: 'CARD', label: 'Card', icon: CreditCard, tone: 'bg-info-soft text-info' },
  { value: 'UPI', label: 'UPI', icon: QrCode, tone: 'bg-warn-soft text-warn' },
  { value: 'CASH', label: 'Cash', icon: Banknote, tone: 'bg-ok-soft text-ok' },
] as const;

function newRequestId() {
  // getRandomValues is also available on an HTTP counter terminal on the local network.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function CafeteriaCounter({ menu, onBilled }: { menu: MenuItem[]; onBilled: (order: Order) => void }) {
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, { item: MenuItem; quantity: number }>>({});
  const [callNumber, setCallNumber] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<CounterPaymentMethod>();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cashReceived, setCashReceived] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ key: string; id: string }>();
  const submitting = useRef(false);

  const currentMenu = new Map(menu.map(item => [item.id, item]));
  const availableItems = menu.filter(item => item.isAvailable && !item.isArchived && item.stock !== 0);
  const shown = availableItems.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()));
  const byCategory = new Map<MenuCategory, MenuItem[]>();
  for (const item of shown) {
    const dishes = byCategory.get(item.category) ?? [];
    dishes.push(item);
    byCategory.set(item.category, dishes);
  }
  const lines = Object.values(cart).filter(line => line.quantity > 0);
  const total = lines.reduce((sum, { item, quantity }) => sum + (currentMenu.get(item.id)?.price ?? item.price) * quantity, 0);
  const totalPaise = Math.round(total * 100);
  const cashReceivedPaise = /^\d+(?:\.\d{1,2})?$/.test(cashReceived) ? Math.round(Number(cashReceived) * 100) : undefined;
  const cashDifference = cashReceivedPaise === undefined ? undefined : cashReceivedPaise - totalPaise;
  const cashValid = cashReceivedPaise !== undefined && cashReceivedPaise >= totalPaise && cashReceivedPaise <= 2147483647;
  const selectedPayment = paymentOptions.find(option => option.value === paymentMethod);

  const changeQuantity = (item: MenuItem, change: number) => {
    setCart(current => ({
      ...current,
      [item.id]: { item, quantity: Math.max(0, (current[item.id]?.quantity ?? 0) + change) },
    }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lines.length || !paymentMethod || submitting.current || (paymentMethod === 'CASH' && !cashValid)) return;
    const input = {
      callNumber: callNumber ? Number(callNumber) : undefined,
      note: note.trim() || undefined,
      paymentMethod,
      cashReceivedPaise: paymentMethod === 'CASH' ? cashReceivedPaise : undefined,
      items: lines.map(({ item, quantity }) => ({ menuItemId: item.id, quantity })),
    };
    const key = JSON.stringify(input);
    if (request.current?.key !== key) request.current = { key, id: newRequestId() };

    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const order = await cafeteriaService.createCounterOrder({ ...input, requestId: request.current.id });
      setCart({});
      setNote('');
      setCallNumber('');
      setPaymentMethod(undefined);
      setCashReceived('');
      request.current = undefined;
      const change = order.cashReceivedPaise == null ? '' :
        ` · Change to return ${formatCurrency((order.cashReceivedPaise - Math.round(order.totalAmount * 100)) / 100)}`;
      toast.success(`${order.orderToken} billed${change}`);
      onBilled(order);
    } catch (err) {
      setError(getErrorMessage(err, 'Couldn’t save the bill. Try again.'));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="min-w-0">
      <fieldset disabled={saving} className="min-w-0 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(245px,31%)] items-start">
        <section className="min-w-0">
          <h2 className="sr-only">Menu</h2>
          <div className="mb-3">
            <Input leading={<Search className="w-4 h-4" aria-hidden />} aria-label="Search counter menu" placeholder="Search dishes" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          {shown.length === 0 && <p className="text-sm text-ink-3 py-4">No available dishes found.</p>}
          <div className="grid gap-3 items-start [grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr))]">
            {[...byCategory].sort(([a], [b]) => a.localeCompare(b)).map(([category, items]) => (
              <section key={category} className="min-w-0 rounded-xl border border-line bg-sunken/60 p-2">
                <h3 className="px-2 py-2 text-sm font-medium">{humanize(category)}</h3>
                <ul className="space-y-1.5">
                  {items.map(item => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="w-full flex items-center justify-between gap-2 text-left rounded-lg border border-line bg-surface px-2.5 py-2.5 hover:border-ink focus-visible:outline focus-visible:outline-2 disabled:opacity-50"
                        disabled={(cart[item.id]?.quantity ?? 0) >= Math.min(item.stock ?? 20, 20)}
                        onClick={() => changeQuantity(item, 1)}
                        aria-label={`Add ${item.name}`}
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-medium break-words">{item.name}</span>
                          <span className="block text-xs mt-1 text-ink-3">{formatCurrency(item.price)}{item.stock != null && ` · ${item.stock} left`}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
                          {!!cart[item.id]?.quantity && cart[item.id].quantity}
                          <Plus className="w-4 h-4" aria-hidden />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>
        <Card className="p-4 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-medium">Current bill</h2>
            <span className="text-sm text-ink-3">Dine in</span>
          </div>
          {lines.length === 0 && <p className="text-sm text-ink-3">Add dishes from the menu.</p>}
          <ul className="divide-y divide-line">
            {lines.map(({ item, quantity }) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <span>{quantity} × {item.name}</span>
                <div className="flex items-center gap-2">
                  <span className="tabular">{formatCurrency((currentMenu.get(item.id)?.price ?? item.price) * quantity)}</span>
                  <Button type="button" size="icon" variant="ghost" onClick={() => changeQuantity(item, -1)} aria-label={`Remove one ${item.name}`}>
                    <Minus className="w-4 h-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Input label="Call number (optional)" type="number" min={1} max={999} step={1} inputMode="numeric" placeholder="e.g. 33" value={callNumber} onChange={e => setCallNumber(e.target.value)} />
          <Textarea label="Kitchen note" rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
          <div className="flex justify-between border-t border-line pt-3 font-medium">
            <span>Total</span><span className="tabular">{formatCurrency(total)}</span>
          </div>
          <Button type="button" variant="secondary" className="w-full justify-between" aria-haspopup="dialog" onClick={() => setPaymentOpen(true)}>
            <span>Payment received by</span>
            <span className="flex items-center gap-1.5">
              {selectedPayment && <selectedPayment.icon className="w-4 h-4" aria-hidden />}
              {selectedPayment?.label ?? 'Choose'}
              <ChevronRight className="w-4 h-4" aria-hidden />
            </span>
          </Button>
          {paymentMethod === 'CASH' && (
            <div className="space-y-2 rounded-lg bg-sunken p-3">
              <Input label="Cash received (₹)" inputMode="decimal" placeholder="0.00" autoFocus value={cashReceived} onChange={e => setCashReceived(e.target.value)} />
              <Button type="button" variant="ghost" size="sm" onClick={() => setCashReceived((totalPaise / 100).toFixed(2))}>
                Exact amount
              </Button>
              <div className="flex justify-between gap-2 text-sm font-medium" aria-live="polite">
                <span>{cashDifference !== undefined && cashDifference < 0 ? 'Amount still due' : 'Change to return'}</span>
                <span className="tabular">{cashDifference === undefined ? '—' : formatCurrency(Math.abs(cashDifference) / 100)}</span>
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-critical">{error}</p>}
          <Button type="submit" className="w-full" isLoading={saving} disabled={!lines.length || !paymentMethod || (paymentMethod === 'CASH' && !cashValid)}>
            <Printer className="w-4 h-4" /> Create bill &amp; print
          </Button>
        </Card>
      </fieldset>
      <Modal isOpen={paymentOpen} onClose={() => setPaymentOpen(false)} title="Payment received by">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {paymentOptions.map(({ value, label, icon: Icon, tone }) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === paymentMethod}
              className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface px-1 py-4 text-sm font-medium hover:border-ink focus-visible:outline focus-visible:outline-2 aria-pressed:border-ink sm:px-4"
              onClick={() => {
                if (value !== paymentMethod) setCashReceived('');
                setPaymentMethod(value);
                setPaymentOpen(false);
              }}
            >
              <span className={`grid h-12 w-12 place-items-center rounded-xl ${tone}`}><Icon className="w-6 h-6" aria-hidden /></span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Modal>
    </form>
  );
}
