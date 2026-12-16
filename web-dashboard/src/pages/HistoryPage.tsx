import React, { useCallback, useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { historyService } from '../services/history.service';
import { HistoryEntry } from '../types';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState, PageHeader, SkeletonRows } from '../components/ui/Feedback';
import { toast } from '../components/ui/Toast';
import { formatDate, getErrorMessage, humanize } from '../lib/utils';

const labelFor = (entry: HistoryEntry) => humanize(entry.action.replace(/\./g, ' '));

export const HistoryPage: React.FC = () => {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await historyService.list(page);
      setEntries(result.entries);
      setTotalPages(result.totalPages);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Couldn’t load your history.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  return <>
    <PageHeader eyebrow="Personal record" title="History" description="A timeline of your orders and account activity." />
    <Card>
      {loading ? <SkeletonRows rows={6} /> : entries.length === 0 ? <EmptyState icon={Activity} title="No activity yet" description="Your completed actions will appear here as you use campus services." /> : <>
        <ul className="divide-y divide-line">
          {entries.map(entry => <li key={entry.id} className="flex gap-4 px-5 py-4">
            <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-ink shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium text-ink">{labelFor(entry)}</p><span className="text-[11px] uppercase tracking-wide text-ink-4">{entry.targetType}</span></div>
              <p className="text-xs text-ink-3 mt-1">{formatDate(entry.createdAt)} · {new Date(entry.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
            </div>
          </li>)}
        </ul>
        {totalPages > 1 && <div className="flex justify-end gap-2 px-5 py-4 border-t border-line"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button><Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(value => value + 1)}>Next</Button></div>}
      </>}
    </Card>
  </>;
};
