import { errorMessage, errorReference } from './api.service';
import { TX_TYPE_LABELS, TxType, WalletTransaction } from './models';
import { NotifyService, ResultDetail, formatAmount } from './notify.service';

/** Pop-up de résultat commun aux dépôts, retraits et transferts. */
export function showTxSuccess(notify: NotifyService, tx: WalletTransaction, extra: ResultDetail[] = []): void {
  const label = TX_TYPE_LABELS[tx.txType];
  notify.result({
    kind: 'success',
    title: `${label} réussi`,
    amount: formatAmount(tx.amount, tx.currency),
    message: `L'opération a été enregistrée et votre solde est à jour.`,
    details: [
      { label: 'Référence', value: tx.reference, mono: true },
      ...extra,
      ...(tx.description ? [{ label: 'Description', value: tx.description }] : []),
      { label: 'Date', value: new Date(tx.createdAt).toLocaleString('fr-FR') },
    ],
  });
}

export function showTxFailure(
  notify: NotifyService,
  txType: TxType,
  amount: number,
  currency: string | undefined,
  err: unknown,
): void {
  const reference = errorReference(err);
  notify.result({
    kind: 'error',
    title: `${TX_TYPE_LABELS[txType]} refusé`,
    amount: currency ? formatAmount(amount, currency) : undefined,
    message: errorMessage(err),
    details: reference
      ? [
          { label: 'Référence de la tentative', value: reference, mono: true },
          { label: 'Traçabilité', value: "Enregistrée avec le statut « Échouée »" },
        ]
      : [],
  });
}
