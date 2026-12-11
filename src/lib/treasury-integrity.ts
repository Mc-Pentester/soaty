export type IntegritySeverity = "CRITICAL" | "WARNING";
export type IntegrityFinding = { code: string; severity: IntegritySeverity; entityType: string; entityId: string; detail: string };
type Account = { id: string; name: string; currency: string; openingBalanceMinor: bigint; active: boolean };
type Adjustment = { id: string; accountId: string; direction: string; amountMinor: bigint };
type Transfer = { id: string; fromAccountId: string; toAccountId: string; amountMinor: bigint };
type Allocation = { id: string; donationId: string; accountId: string; amountMinor: bigint; accountCurrency: string; donationAmountMinor: bigint; donationCurrency: string; donationStatus: string };
type ExpensePayment = { id: string; expenseId: string; accountId: string; amountMinor: bigint; accountCurrency: string; expenseAmountMinor: bigint; expenseCurrency: string; approvalStatus: string | null };
type CashCount = { id: string; accountId: string; expectedBalanceMinor: bigint; countedBalanceMinor: bigint; differenceMinor: bigint; resolution: null | { status: string; adjustment: null | { accountId: string; direction: string; amountMinor: bigint; occurredAt: Date } }; countedAt: Date };
type BankStatementLine = { direction: string; amountMinor: bigint; matchedEntryId: string | null; matchedType: string | null; matchedAt: Date | null; matchedById: string | null };
type BankStatement = { id: string; status: string; openingBalanceMinor: bigint; closingBalanceMinor: bigint; lines: BankStatementLine[] };
const validAmount = (amount: bigint) => amount > 0n;

export function inspectTreasuryIntegrity(input: {
  accounts: Account[]; adjustments: Adjustment[]; transfers: Transfer[]; allocations: Allocation[];
  expensePayments: ExpensePayment[]; cashCounts: CashCount[]; bankStatements: BankStatement[];
}) {
  const findings: IntegrityFinding[] = [];
  const add = (code: string, severity: IntegritySeverity, entityType: string, entityId: string, detail: string) => findings.push({ code, severity, entityType, entityId, detail });
  const accounts = new Map(input.accounts.map(account => [account.id, account]));
  const balances = new Map(input.accounts.map(account => [account.id, account.openingBalanceMinor]));

  for (const row of input.adjustments) {
    const account = accounts.get(row.accountId);
    if (!account || !validAmount(row.amountMinor) || !["INCREASE", "DECREASE"].includes(row.direction)) {
      add("INVALID_ADJUSTMENT", "CRITICAL", "TreasuryAdjustment", row.id, "Ajustement lié à un compte absent, un sens inconnu ou un montant non positif.");
      continue;
    }
    balances.set(row.accountId, (balances.get(row.accountId) ?? 0n) + (row.direction === "INCREASE" ? row.amountMinor : -row.amountMinor));
  }
  for (const row of input.transfers) {
    const source = accounts.get(row.fromAccountId); const destination = accounts.get(row.toAccountId);
    if (!source || !destination || source.id === destination.id || source.currency !== destination.currency || !validAmount(row.amountMinor)) {
      add("INVALID_TRANSFER", "CRITICAL", "TreasuryTransfer", row.id, "Transfert avec comptes invalides, devise différente ou montant non positif."); continue;
    }
    balances.set(source.id, (balances.get(source.id) ?? 0n) - row.amountMinor);
    balances.set(destination.id, (balances.get(destination.id) ?? 0n) + row.amountMinor);
  }

  const validAllocations = input.allocations.filter(row => {
    const account = accounts.get(row.accountId);
    const valid = !!account && account.currency === row.accountCurrency && row.accountCurrency === row.donationCurrency
      && row.donationStatus === "VALIDATED" && validAmount(row.amountMinor) && validAmount(row.donationAmountMinor);
    if (!valid) add("INVALID_DONATION_ALLOCATION", "CRITICAL", "TreasuryDonationAllocation", row.id, "Affectation incompatible avec le compte, la devise, le statut du don ou le montant.");
    return valid;
  });
  const allocated = new Map<string, bigint>(); const donationLimits = new Map<string, bigint>();
  for (const row of validAllocations) {
    allocated.set(row.donationId, (allocated.get(row.donationId) ?? 0n) + row.amountMinor);
    donationLimits.set(row.donationId, row.donationAmountMinor);
  }
  const overallocated = new Set<string>();
  for (const [id, total] of allocated) if (total > (donationLimits.get(id) ?? 0n)) {
    overallocated.add(id);
    add("DONATION_OVERALLOCATED", "CRITICAL", "Donation", id, "Le total des affectations valides dépasse le montant du don ; aucune affectation de ce don n’est incluse dans le solde recalculé.");
  }
  for (const row of validAllocations) if (!overallocated.has(row.donationId)) balances.set(row.accountId, (balances.get(row.accountId) ?? 0n) + row.amountMinor);

  const validPayments = input.expensePayments.filter(row => {
    const account = accounts.get(row.accountId);
    const valid = !!account && account.currency === row.accountCurrency && row.accountCurrency === row.expenseCurrency
      && row.approvalStatus === "APPROVED" && validAmount(row.amountMinor) && validAmount(row.expenseAmountMinor);
    if (!valid) add("INVALID_EXPENSE_PAYMENT", "CRITICAL", "TreasuryExpensePayment", row.id, "Paiement lié à un compte/devise invalide, dépense non approuvée ou montant non positif.");
    return valid;
  });
  const paid = new Map<string, bigint>(); const expenseLimits = new Map<string, bigint>();
  for (const row of validPayments) {
    paid.set(row.expenseId, (paid.get(row.expenseId) ?? 0n) + row.amountMinor);
    expenseLimits.set(row.expenseId, row.expenseAmountMinor);
  }
  const overpaid = new Set<string>();
  for (const [id, total] of paid) if (total > (expenseLimits.get(id) ?? 0n)) {
    overpaid.add(id);
    add("EXPENSE_OVERPAID", "CRITICAL", "Expense", id, "Le total des paiements valides dépasse le montant de la dépense ; aucun paiement de cette dépense n’est inclus dans le solde recalculé.");
  }
  for (const row of validPayments) if (!overpaid.has(row.expenseId)) balances.set(row.accountId, (balances.get(row.accountId) ?? 0n) - row.amountMinor);

  for (const [accountId, balance] of balances) if (balance < 0n) add("NEGATIVE_TREASURY_BALANCE", "CRITICAL", "TreasuryAccount", accountId, "Le solde calculé du compte est négatif.");

  for (const row of input.cashCounts) {
    if (row.differenceMinor !== row.countedBalanceMinor - row.expectedBalanceMinor) add("CASH_COUNT_DIFFERENCE_MISMATCH", "CRITICAL", "TreasuryCashCount", row.id, "L’écart enregistré ne correspond pas au comptage moins le solde attendu.");
    if (row.resolution?.status === "EXPLAINED_NO_ADJUSTMENT" && row.resolution.adjustment) add("CASH_COUNT_RESOLUTION_CONFLICT", "CRITICAL", "TreasuryCashCount", row.id, "Une résolution sans ajustement référence pourtant un ajustement.");
    if (row.resolution?.status === "ADJUSTMENT_RECORDED") {
      const adjustment = row.resolution.adjustment; const direction = row.differenceMinor > 0n ? "INCREASE" : "DECREASE";
      if (!adjustment || adjustment.accountId !== row.accountId || adjustment.direction !== direction
        || adjustment.amountMinor !== (row.differenceMinor < 0n ? -row.differenceMinor : row.differenceMinor) || adjustment.occurredAt < row.countedAt) {
        add("CASH_COUNT_ADJUSTMENT_MISMATCH", "CRITICAL", "TreasuryCashCount", row.id, "L’ajustement associé ne correspond pas au compte, au sens, au montant ou à la date du comptage.");
      }
    }
    if (row.differenceMinor === 0n && row.resolution) add("ZERO_VARIANCE_RESOLVED", "WARNING", "TreasuryCashCount", row.id, "Un comptage sans écart possède une résolution.");
  }

  for (const statement of input.bankStatements) {
    let calculated = statement.openingBalanceMinor;
    for (const [index, line] of statement.lines.entries()) {
      const validDirection = line.direction === "CREDIT" || line.direction === "DEBIT";
      const validLineAmount = validAmount(line.amountMinor);
      if (!validDirection || !validLineAmount) add("INVALID_BANK_STATEMENT_LINE", "CRITICAL", "TreasuryBankStatementLine", statement.id + ":" + index, "Ligne bancaire avec sens inconnu ou montant non positif ; elle est exclue du calcul du solde.");
      else calculated += line.direction === "CREDIT" ? line.amountMinor : -line.amountMinor;
      const matchFields = [line.matchedType, line.matchedEntryId, line.matchedAt, line.matchedById];
      const present = matchFields.filter(value => value !== null).length;
      if (present !== 0 && present !== matchFields.length) add("INCOMPLETE_BANK_LINE_MATCH_METADATA", "CRITICAL", "TreasuryBankStatementLine", statement.id + ":" + index, "Les métadonnées de rapprochement doivent être toutes renseignées ou toutes absentes.");
    }
    if (statement.status === "RECONCILED" && statement.lines.some(line => !line.matchedEntryId || !line.matchedType || !line.matchedAt || !line.matchedById)) {
      add("RECONCILED_STATEMENT_HAS_UNMATCHED_LINES", "CRITICAL", "TreasuryBankStatement", statement.id, "Un relevé clôturé contient des lignes non rapprochées ou des métadonnées de rapprochement incomplètes.");
    }
    if (statement.status === "RECONCILED" && calculated !== statement.closingBalanceMinor) add("BANK_STATEMENT_BALANCE_MISMATCH", "CRITICAL", "TreasuryBankStatement", statement.id, "Le solde de clôture ne correspond pas aux lignes bancaires valides du relevé.");
  }
  return {
    checkedAt: new Date().toISOString(),
    scanned: { accounts: input.accounts.length, adjustments: input.adjustments.length, transfers: input.transfers.length, allocations: input.allocations.length, expensePayments: input.expensePayments.length, cashCounts: input.cashCounts.length, bankStatements: input.bankStatements.length },
    summary: { critical: findings.filter(item => item.severity === "CRITICAL").length, warnings: findings.filter(item => item.severity === "WARNING").length, healthy: findings.length === 0 },
    findings, readOnly: true as const,
  };
}
