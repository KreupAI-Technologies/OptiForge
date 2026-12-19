import { redirect } from 'next/navigation';

/** Bank accounts live in Cash > Bank accounts (finance bank_accounts). */
export default function BankAccountsRedirect() {
  redirect('/finance/cash/bank-accounts');
}
