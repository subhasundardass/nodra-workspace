import type { ReactNode } from "react";

import { DataField } from "@/components/doctype/fields/data-field";
import { LinkField } from "@/components/doctype/fields/link-field";
import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { Textarea } from "@/components/ui/textarea";
import DateField from "@/components/doctype/fields/date-field";
import { formatDate } from "@/lib/format";

interface ReceiptEntryFormProps {
  form: NodraForm;
  buyerBalance: number | null;
  balanceLoading?: boolean;
  buyerTitleField: string;
  onBuyerChange: (buyer: string) => void;
  selectedBuyer: string;
  onDateChange: (date: string) => void;
  openInvoices: {
    invoice: string;
    invoice_date: string;
    outstanding: number;
  }[];
  allocations: Record<string, string>;
  onAllocationChange: (invoice: string, amount: string) => void;
}

function FieldRow({
  label,
  htmlFor,
  required = false,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[120px_minmax(0,1fr)] items-start gap-3">
      <label
        htmlFor={htmlFor}
        className="pt-2 text-sm font-medium text-muted-foreground"
      >
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </label>

      <div className="min-w-0 *:w-full">{children}</div>
    </div>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-4 md:p-5">
      <div className="space-y-1">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Math.abs(value));
}

export function ReceiptEntryForm({
  form,
  buyerBalance,
  balanceLoading = false,
  buyerTitleField,
  onBuyerChange,
  selectedBuyer,
  onDateChange,
  openInvoices,
  allocations,
  onAllocationChange,
}: ReceiptEntryFormProps) {
  return (
    <div className="space-y-2">
      {/* Receipt Information */}
      <FormSection
        title="Receipt Information"
        description="Select the buyer and enter the receipt details."
      >
        <form.Field name="transaction_date">
          {(field) => (
            <FieldRow label="Transaction Date" htmlFor={field.name} required>
              <DateField
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onChange={(value) => {
                  field.handleChange(value);
                  onDateChange(value);
                }}
                required
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="buyer">
          {(field) => (
            <FieldRow label="Buyer" htmlFor={field.name} required>
              <LinkField
                doctype="Party"
                titleField={buyerTitleField}
                value={String(field.state.value ?? "")}
                onChange={(value) => {
                  const buyer = String(value ?? "");
                  field.handleChange(buyer);
                  onBuyerChange(buyer);
                }}
                required
                placeholder="Select Buyer"
              />
            </FieldRow>
          )}
        </form.Field>

        <div className="md:col-span-2">
          <div className="rounded-md border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-muted-foreground">
                Previous Buyer Balance
              </span>

              {balanceLoading ? (
                <span className="text-sm text-muted-foreground">
                  Loading balance...
                </span>
              ) : buyerBalance === null ? (
                <span className="text-sm text-muted-foreground">
                  Select a buyer
                </span>
              ) : (
                <div className="text-right">
                  <div
                    className={`text-base font-semibold ${
                      buyerBalance < 0
                        ? "text-green-600"
                        : buyerBalance > 0
                          ? "text-orange-600"
                          : "text-muted-foreground"
                    }`}
                  >
                    {formatCurrency(buyerBalance)}
                  </div>

                  <span className="text-xs text-muted-foreground">
                    {buyerBalance > 0
                      ? "Outstanding"
                      : buyerBalance < 0
                        ? "Advance"
                        : "Settled"}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <form.Field name="amount_received">
          {(field) => (
            <FieldRow label="Amount Received" htmlFor={field.name} required>
              <DataField
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onChange={(value) => field.handleChange(value)}
                required
                placeholder="Enter amount"
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="payment_mode">
          {(field) => (
            <FieldRow label="Payment Mode" htmlFor={field.name} required>
              <select
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                required
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Select payment mode</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
                <option value="Other">Other</option>
              </select>
            </FieldRow>
          )}
        </form.Field>

        <div className="md:col-span-2">
          <form.Subscribe
            selector={(state) => Number(state.values.amount_received ?? 0)}
          >
            {(amountReceived) => {
              const allocated = Object.values(allocations).reduce(
                (sum, value) => sum + (Number(value) || 0),
                0,
              );
              const difference = Number(amountReceived || 0) - allocated;
              const isOverAllocated = difference < -0.01;
              const advanceAmount = Math.max(0, difference);
              return (
                <section className="space-y-3 rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold">
                        Payment Allocation
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Allocate the amount against invoices. Any unallocated amount will remain as an advance with this buyer.
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <div>Allocated {formatCurrency(allocated)}</div>
                      <div>Received {formatCurrency(amountReceived || 0)}</div>
                      <div className={isOverAllocated ? "font-medium text-destructive" : "font-medium text-green-600"}>
                        {isOverAllocated
                          ? `Over allocated ${formatCurrency(-difference)}`
                          : advanceAmount > 0.01
                            ? `Buyer advance ${formatCurrency(advanceAmount)}`
                            : "Fully allocated"}
                      </div>
                    </div>
                  </div>
                  {!selectedBuyer ? (
                    <p className="text-sm text-muted-foreground">
                      Select a buyer to load outstanding invoices.
                    </p>
                  ) : openInvoices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No outstanding invoices for this buyer on the receipt
                      date.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-sm">
                        <thead>
                          <tr className="border-b text-left">
                            <th className="py-2 pr-3">Invoice Date</th>
                            <th className="py-2 pr-3">Invoice</th>
                            <th className="py-2 pr-3 text-right">
                              Outstanding
                            </th>
                            <th className="w-40 py-2 text-right">Allocate</th>
                          </tr>
                        </thead>
                        <tbody>
                          {openInvoices.map((invoice) => (
                            <tr
                              key={invoice.invoice}
                              className="border-b last:border-0"
                            >
                              <td className="py-2 pr-3">
                                {formatDate(invoice.invoice_date)}
                              </td>
                              <td className="py-2 pr-3">{invoice.invoice}</td>
                              <td className="py-2 pr-3 text-right tabular-nums">
                                {formatCurrency(invoice.outstanding)}
                              </td>
                              <td className="py-2 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  max={invoice.outstanding}
                                  step="0.01"
                                  value={allocations[invoice.invoice] ?? ""}
                                  onChange={(event) =>
                                    onAllocationChange(
                                      invoice.invoice,
                                      event.target.value,
                                    )
                                  }
                                  className="h-9 w-36 rounded-md border border-input bg-background px-3 text-right tabular-nums"
                                  aria-label={`Allocate amount to invoice ${invoice.invoice}`}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            }}
          </form.Subscribe>
        </div>

      </FormSection>

      {/* Payment Details */}
      <form.Subscribe selector={(state) => state.values.payment_mode}>
        {(paymentMode) => (
          <>
            {paymentMode && paymentMode !== "Cash" && (
              <FormSection
                title="Payment Details"
                description="Select the account receiving this payment."
              >
                <form.Field name="bank_account">
                  {(field) => (
                    <FieldRow
                      label="Bank Account"
                      htmlFor={field.name}
                      required
                    >
                      <LinkField
                        doctype="Account"
                        titleField="account_name"
                        value={String(field.state.value ?? "")}
                        onChange={(value) =>
                          field.handleChange(String(value ?? ""))
                        }
                        required
                        placeholder="Select receiving account"
                      />
                    </FieldRow>
                  )}
                </form.Field>

                {paymentMode !== "Other" && (
                  <form.Field name="payment_reference">
                    {(field) => (
                      <FieldRow
                        label={
                          paymentMode === "Cheque"
                            ? "Cheque Number"
                            : "UTR / Reference"
                        }
                        htmlFor={field.name}
                      >
                        <DataField
                          id={field.name}
                          name={field.name}
                          value={String(field.state.value ?? "")}
                          onChange={field.handleChange}
                          placeholder="Enter payment reference"
                        />
                      </FieldRow>
                    )}
                  </form.Field>
                )}
              </FormSection>
            )}
          </>
        )}
      </form.Subscribe>

      {/* Additional Information */}
      <FormSection
        title="Additional Information"
        description="Add an optional description or internal remarks."
      >
        <div className="md:col-span-2">
          <form.Field name="description">
            {(field) => (
              <div className="space-y-2">
                <label htmlFor={field.name} className="text-sm font-medium">
                  Description
                </label>
                <Textarea
                  id={field.name}
                  name={field.name}
                  value={String(field.state.value ?? "")}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter receipt description"
                  className="min-h-20 resize-y bg-background"
                />
              </div>
            )}
          </form.Field>
        </div>

        <div className="md:col-span-2">
          <form.Field name="remarks">
            {(field) => (
              <div className="space-y-2">
                <label htmlFor={field.name} className="text-sm font-medium">
                  Remarks
                </label>
                <Textarea
                  id={field.name}
                  name={field.name}
                  value={String(field.state.value ?? "")}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter remarks"
                  className="min-h-20 resize-y bg-background"
                />
              </div>
            )}
          </form.Field>
        </div>
      </FormSection>
    </div>
  );
}
