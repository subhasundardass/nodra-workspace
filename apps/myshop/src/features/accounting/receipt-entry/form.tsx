import type { ReactNode } from "react";

import { DataField } from "@/components/doctype/fields/data-field";
import { LinkField } from "@/components/doctype/fields/link-field";
import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { Textarea } from "@/components/ui/textarea";
import DateField from "@/components/doctype/fields/date-field";

interface ReceiptEntryFormProps {
  form: NodraForm;
  buyerBalance: number | null;
  balanceLoading?: boolean;
  buyerTitleField: string;
  onBuyerChange: (buyer: string) => void;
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
                onChange={field.handleChange}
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
