import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { api } from '../services/api';
import type { InvoiceDetail } from '../types';
import { formatINR, formatDate, formatDateTime } from '../utils/format';
import { Button, StatusTag, LoadingState, ErrorBanner } from '../components/ui';
import { BrandMark } from '../components/BrandMark';

export function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .get<InvoiceDetail>(`/invoices/${id}`)
      .then((res) => setInvoice(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load invoice.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingState label="Loading invoice..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!invoice) return null;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between no-print">
        <Button variant="ghost" size="sm" onClick={() => navigate('/payments')}>
          <ArrowLeft className="w-3.5 h-3.5" /> Back to billing
        </Button>
        <Button variant="primary" size="sm" onClick={() => window.print()}>
          <Printer className="w-3.5 h-3.5" /> Print / Save PDF
        </Button>
      </div>

      <article className="print-surface bg-[#101010] border border-[#282828] rounded-[6px] p-6 sm:p-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#282828] pb-6">
          <div className="space-y-2">
            <div className="no-print">
              <BrandMark />
            </div>
            <p className="hidden print:block text-[20px] font-bold tracking-tight">StayDesk Hotel</p>
            <p className="text-[12px] text-[#757575] print-muted">
              Hotel Property Management · Finalized Stay Invoice
            </p>
          </div>

          <div className="sm:text-right space-y-1">
            <p className="text-[11px] uppercase tracking-[0.08em] text-[#757575] print-muted">
              Invoice Number
            </p>
            <p className="text-[18px] font-semibold tabular-nums">{invoice.invoice_number}</p>
            <p className="text-[12px] text-[#757575] print-muted tabular-nums">
              Issued {formatDateTime(invoice.generated_at)}
            </p>
            <div className="pt-1 no-print flex sm:justify-end">
              <StatusTag status={invoice.payment_status} />
            </div>
          </div>
        </div>

        {/* Guest & Stay info */}
        <div className="grid sm:grid-cols-2 gap-6 text-[13px]">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575] print-muted mb-1">
              Billed To
            </p>
            <p className="font-semibold text-[15px]">{invoice.guest_name}</p>
            <p className="text-[#A0A0A0] print-muted tabular-nums">{invoice.guest_phone}</p>
            {invoice.guest_email && (
              <p className="text-[#A0A0A0] print-muted">{invoice.guest_email}</p>
            )}
            {invoice.guest_address && (
              <p className="text-[#757575] print-muted">{invoice.guest_address}</p>
            )}
          </div>

          <div className="space-y-1 sm:text-right">
            <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575] print-muted mb-1">
              Stay Summary
            </p>
            <p className="font-medium tabular-nums">
              Room {invoice.room_number} — {invoice.room_type}
            </p>
            <p className="text-[#A0A0A0] print-muted tabular-nums">
              {formatDate(invoice.check_in)} → {formatDate(invoice.check_out)}
            </p>
            <p className="text-[#757575] print-muted tabular-nums">
              Booking #{invoice.booking_id} · {invoice.nights} night(s) · {invoice.guest_count} guest(s)
            </p>
          </div>
        </div>

        {/* Charges Table */}
        <div className="border border-[#282828] rounded-[6px] overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#0c0c0c] print-surface border-b border-[#282828] text-[11px] uppercase tracking-[0.06em] text-[#757575] print-muted">
              <tr>
                <th className="py-3 px-4 font-medium">Description</th>
                <th className="py-3 px-3 font-medium text-right">Nights</th>
                <th className="py-3 px-3 font-medium text-right">Agreed Rate</th>
                <th className="py-3 px-4 font-medium text-right">Line Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="py-4 px-4">
                  <p className="font-medium">Accommodation — Room {invoice.room_number}</p>
                  <p className="text-[12px] text-[#757575] print-muted">
                    {invoice.room_type} category (rate snapshot preserved from booking)
                  </p>
                </td>
                <td className="py-4 px-3 text-right tabular-nums">{invoice.nights}</td>
                <td className="py-4 px-3 text-right tabular-nums">{formatINR(invoice.nightly_rate)}</td>
                <td className="py-4 px-4 text-right tabular-nums font-medium">
                  {formatINR(invoice.finalized_amount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Payment History */}
        {invoice.payments.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.06em] text-[#757575] print-muted">
              Payments Applied
            </p>
            <div className="border border-[#282828] rounded-[6px] overflow-hidden">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#0c0c0c] print-surface border-b border-[#282828] text-[#757575] print-muted">
                  <tr>
                    <th className="py-2 px-4 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium">Method</th>
                    <th className="py-2 px-3 font-medium">Reference</th>
                    <th className="py-2 px-4 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1f1f]">
                  {invoice.payments.map((p) => (
                    <tr key={p.payment_id}>
                      <td className="py-2 px-4 tabular-nums">{formatDateTime(p.payment_date)}</td>
                      <td className="py-2 px-3">{p.payment_method}</td>
                      <td className="py-2 px-3 text-[#757575] print-muted">{p.reference_note || '—'}</td>
                      <td className="py-2 px-4 text-right tabular-nums">{formatINR(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Totals */}
        <div className="flex justify-end">
          <div className="w-full sm:w-72 space-y-2 text-[13px] border-t border-[#282828] pt-4">
            <div className="flex justify-between">
              <span className="text-[#757575] print-muted">Finalized total</span>
              <span className="font-medium tabular-nums">{formatINR(invoice.finalized_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#757575] print-muted">Amount paid</span>
              <span className="tabular-nums">{formatINR(invoice.amount_paid)}</span>
            </div>
            <div className="flex justify-between border-t border-[#282828] pt-2 text-[15px] font-semibold">
              <span>Balance due</span>
              <span className="tabular-nums">{formatINR(invoice.balance_due)}</span>
            </div>
          </div>
        </div>

        <footer className="border-t border-[#282828] pt-4 text-[11px] text-[#757575] print-muted flex flex-wrap justify-between gap-2">
          <span>Generated by {invoice.generated_by_name}</span>
          <span>StayDesk DBMS Academic Project — Manual Billing Record</span>
        </footer>
      </article>
    </div>
  );
}
