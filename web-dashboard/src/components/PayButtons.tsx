import { CounterPaymentMethod } from '../types';
import { Button } from './ui/Button';

const methods: { value: CounterPaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
];

/** One tap records the payment and sends the order to the kitchen. */
export function PayButtons({ busy, onPaid }: { busy: boolean; onPaid: (method: CounterPaymentMethod) => void }) {
  return (
    <span className="flex items-center gap-1">
      <span className="text-xs text-ink-3 mr-1">Paid by</span>
      {methods.map(m => (
        <Button key={m.value} size="sm" disabled={busy} aria-label={`Mark paid by ${m.label}`} onClick={() => onPaid(m.value)}>
          {m.label}
        </Button>
      ))}
    </span>
  );
}
