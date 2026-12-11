export type IntegritySeverity = "CRITICAL" | "WARNING";

export type IntegrityFinding = {
  code: string;
  severity: IntegritySeverity;
  entityType: string;
  entityId: string;
  detail: string;
};

type Account = { id: string; name: string; currency: string; openingBalanceMinor: bigint; active: boolean };
type Adjustment = { id: string; accountId: string; direction: string; amountMinor: bigint };
type Transfer = { id: string; fromAccountId: string; toAccountId: string; amountMinor: bigint };
type Allocation = { id: string; donationId: string; accountId: string; amountMinor: bigint; accountCurrency: string; donationAmountMinor: bigint; donationCurrency: string; donationStatus: string };
type ExpensePayment = { id: string; expenseId: string; accountId: string; amountMinor: bigint; accountCurrency: string; expenseAmountMinor: bigint; expenseCurrency: string; approvalStatus: string | null };
type CashCount = { id: string; accountId: string; expectedBalanceMinor: bigint; countedBalanceMinor: bigint; differenceMinor: bigint; resolution: null | { status: string; adjustment: null | { accountId: string; direction: string; amountMinor: bigint; occurredAt: Date } }; countedAt: Date };
type BankStatement = { id: string; status: string; openingBalanceMinor: bigint; closingBalanceMinor: bigint; lines: Array<{ direction: string; amountMinor: bigint; matchedEntryId: string | null }> };

export function inspectTreasuryIntegrity(input: {
  accounts: Account[];
  adjustments: Adjustment[];
  transfers: Transfer[];
  allocations: Allocation[];
  expensePayments: ExpensePayment[];
  cashCounts: CashCount[];
  bankStatements: BankStatement[];
}) {
  const findings: IntegrityFinding[] = [];
  const add = (code: string, severity: IntegritySeverity, entityType: string, entityId: string, detail: string) =>
    findings.push({ code, severity, entityType, entityId, detail });
  const accounts = new Map(input.accounts.map(account => [account.id, account]));
  const balances = new Map(input.accounts.map(account => [account.id, account.openingBalanceMinor]));

  for (const row of input.adjustments) {
    const account = accounts.get(row.accountId);
    if (!account || row.amountMinor <= 0n) {
      add("INVALID_ADJUSTMENT", "CRITICAL", "TreasuryAdjustment", row.id, "Ajustement lié à un compte absent ou montant non positif.");
      continue;
    }
    balances.set(row.accountId, (balances.get(row.accountId) ?? 0n) + (row.direction === "INCREASE" ? row.amountMinor : row.direction === "DECREASE" ? -row.amountMinor : 0n));
    if (!["INCREASE", "DECREASE"].includes(row.direction)) add("INVALID_ADJUSTMENT_DIRECTION", "CRITICAL", "TreasuryAdjustment", row.id, "Sens d’ajustement inconnu.");
  }

  for (const row of input.transfers) {
    const source = accounts.get(row.fromAccountId);
    const destination = accounts.get(row.toAccountId);
    if (!source || !destination || source.id === destination.id || source.currency !== destination.currency || row.amountMinor <= 0n) {
      add("INVALID_TRANSFER", "CRITICAL", "TreasuryTransfer", row.id, "Transfert avec comptes invalides, devise différente ou montant non positif.");
      continue;
    }
    balances.set(source.id, (balances.get(source.id) ?? 0n) - row.amountMinor);
    balances.set(destination.id, (balances.get(destination.id) ?? 0n) + row.amountMinor);
  }

  for (const row of input.allocations) {
    const account = accounts.get(row.accountId);
    if (!account || account.currency !== row.accountCurrency || row.accountCurrency !== row.donationCurrency || row.donationStatus !== "VALIDATED" || row.amountMinor <= 0n) {
      add("INVALID_DONATION_ALLOCATION", "CRITICAL", "TreasuryDonationAllocation", row.id, "Affectation incompatible avec le compte, la devise, le statut du don ou le montant.");
    }
    balances.set(row.accountId, (balances.get(row.accountId) ?? 0n) + row.amountMinor);
  }

  const allocatedByDonation = new Map<string, bigint>();
  for (const row of input.allocations) allocatedByDonation.set(row.donationId, (allocatedByDonation.get(row.donationId) ?? 0n) + row.amountMinor);
  for (const row of input.allocations) {
    if ((allocatedByDonation.get(row.donationId) ?? 0n) > row.donationAmountMinor) {
      add("DONATION_OVERALLOCATED", "CRITICAL", "Donation", row.donationId, "Le total des affectations dépasse le montant du don.");
      allocatedByDonation.set(row.donationId, -1n);
    }
  }

  for (const row of input.expensePayments) {
    if (!accounts.has(row.accountId) || row.accountCurrency !== row.expenseCurrency || row.approvalStatus !== "APPROVED" || row.amountMinor <= 0n) {
      add("INVALID_EXPENSE_PAYMENT", "CRITICAL", "TreasuryExpensePayment", row.id, "Paiement lié à un compte/devise invalide, dépense non approuvée ou montant non positif.");
    }
    balances.set(row.accountId, (balances.get(row.accountId) ?? 0n) - row.amountMinor);
  }
  const paidByExpense = new Map<string, bigint>();
  for (const row of input.expensePayments) paidByExpense.set(row.expenseId, (paidByExpense.get(row.expenseId) ?? 0n) + row.amountMinor);
  for (const row of input.expensePayments) {
    if ((paidByExpense.get(row.expenseId) ?? 0n) > row.expenseAmountMinor) {
      add("EXPENSE_OVERPAID", "CRITICAL", "Expense", row.expenseId, "Le total des paiements dépasse le montant de la dépense.");
      paidByExpense.set(row.expenseId, -1n);
    }
  }

  for (const [accountId, balance] of balances) {
    if (balance < 0n) add("NEGATIVE_TREASURY_BALANCE", "CRITICAL", "TreasuryAccount", accountId, "Le solde calculé du compte est négatif.");
  }

  for (const row of input.cashCounts) {
    if (row.differenceMinor !== row.countedBalanceMinor - row.expectedBalanceMinor) {
      add("CASH_COUNT_DIFFERENCE_MISMATCH", "CRITICAL", "TreasuryCashCount", row.id, "L’écart enregistré ne correspond pas au comptage moins le solde attendu.");
    }
    if (row.resolution?.status === "EXPLAINED_NO_ADJUSTMENT" && row.resolution.adjustment) {
      add("CASH_COUNT_RESOLUTION_CONFLICT", "CRITICAL", "TreasuryCashCount", row.id, "Une résolution sans ajustement référence pourtant un ajustement.");
    }
    if (row.resolution?.status === "ADJUSTMENT_RECORDED") {
      const adjustment = row.resolution.adjustment;
      const direction = row.differenceMinor > 0n ? "INCREASE" : "DECREASE";
      if (!adjustment || adjustment.accountId !== row.accountId || adjustment.direction !== direction || adjustment.amountMinor !== (row.differenceMinor < 0n ? -row.differenceMinor : row.differenceMinor) || adjustment.occurredAt < row.countedAt) {
        add("CASH_COUNT_ADJUSTMENT_MISMATCH", "CRITICAL", "TreasuryCashCount", row.id, "L’ajustement associé ne correspond pas au compte, au sens, au montant ou à la date du comptage.");
      }
    }
    if (row.differenceMinor === 0n && row.resolution) {
      add("ZERO_VARIANCE_RESOLVED", "WARNING", "TreasuryCashCount", row.id, "Un comptage sans écart possède une résolution.");
    }
  }

  for (const statement of input.bankStatements) {
    const calculated = statement.openingBalanceMinor + statement.lines.reduce((sum, line) => sum + (line.direction === "CREDIT" ? line.amountMinor : line.direction === "DEBIT" ? -line.amountMinor : 0n), 0n);
    if (statement.status === "RECONCILED" && statement.lines.some(line => !line.matchedEntryId)) {
      add("RECONCILED_STATEMENT_HAS_UNMATCHED_LINES", "CRITICAL", "TreasuryBankStatement", statement.id, "Un relevé clôturé contient des lignes non rapprochées.");
    }
    if (statement.status === "RECONCILED" && calculated !== statement.closingBalanceMinor) {
      add("BANK_STATEMENT_BALANCE_MISMATCH", "CRITICAL", "TreasuryBankStatement", statement.id, "Le solde de clôture ne correspond pas aux lignes du relevé.");
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    scanned: {
      accounts: input.accounts.length, adjustments: input.adjustments.length, transfers: input.transfers.length,
      allocations: input.allocations.length, expensePayments: input.expensePayments.length,
      cashCounts: input.cashCounts.length, bankStatements: input.bankStatements.length,
    },
    summary: {
      critical: findings.filter(item => item.severity === "CRITICAL").length,
      warnings: findings.filter(item => item.severity === "WARNING").length,
      healthy: findings.length === 0,
    },
    findings,
    readOnly: true as const,
  };
}
