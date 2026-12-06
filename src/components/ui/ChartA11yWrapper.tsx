import React, { useId, useState } from 'react';
import { Table2, ChevronUp } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';

export interface ChartTableColumn<Row> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: Row, index: number) => React.ReactNode;
}

interface ChartA11yWrapperProps<Row> {
  summaryLabel: string;
  tableCaption: string;
  columns: ChartTableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row, index: number) => string | number;
  children: React.ReactNode;
  defaultShowTable?: boolean;
  className?: string;
}

export default function ChartA11yWrapper<Row>({
  summaryLabel,
  tableCaption,
  columns,
  rows,
  getRowKey,
  children,
  defaultShowTable = false,
  className,
}: ChartA11yWrapperProps<Row>) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [showTable, setShowTable] = useState(defaultShowTable);
  const tableRegionId = useId();

  return (
    <div className={cn('space-y-3', className)}>
      <div role="img" aria-label={summaryLabel} className="w-full">
        <span className="sr-only">{summaryLabel}</span>
        {children}
      </div>

      {rows.length > 0 && (
        <div>
          <button
            type="button"
            aria-expanded={showTable}
            aria-controls={tableRegionId}
            onClick={() => setShowTable((prev) => !prev)}
            className="min-h-11 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {showTable ? (
              <ChevronUp className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
            ) : (
              <Table2 className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
            )}
            <span>
              {showTable
                ? isEn
                  ? 'Hide Data Table'
                  : 'Sembunyikan Tabel Data'
                : isEn
                  ? 'View Data Table (Accessible)'
                  : 'Lihat Tabel Data'}
            </span>
          </button>

          {showTable && (
            <div
              id={tableRegionId}
              role="region"
              aria-label={tableCaption}
              tabIndex={0}
              className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <table className="w-full text-left border-collapse text-sm">
                <caption className="sr-only">{tableCaption}</caption>
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        scope="col"
                        className={cn(
                          'py-3 px-3.5 whitespace-nowrap',
                          col.align === 'right' && 'text-right',
                          col.align === 'center' && 'text-center',
                        )}
                      >
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {rows.map((row, idx) => (
                    <tr
                      key={getRowKey(row, idx)}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'py-2.5 px-3.5 text-slate-800 dark:text-slate-200',
                            col.align === 'right' && 'text-right',
                            col.align === 'center' && 'text-center',
                          )}
                        >
                          {col.render(row, idx)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
