import { useState } from 'react';
import { Ban, Check, Lock, Pause, Trash2, UserX, type LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { readFunctionError } from '@/lib/functionErrors';
import { formatDate } from '@/lib/locale';
import { formatAccountNumber } from '@/lib/accountNumber';
import { Field, Modal, Notice, StatusPill, buttonBase, buttonVariants, inputClass } from '@/components/ui/primitives';
import type { Profile, ProfileStatus } from '@/types/bank';

type StatusAction = Exclude<ProfileStatus, 'pending'>;

const ACTION_DONE: Record<StatusAction, string> = {
  active: 'activated',
  rejected: 'rejected',
  suspended: 'suspended',
  blocked: 'blocked',
};

const ACTION_CARDS: Record<
  StatusAction,
  { label: string; field: string; hint: string; required: boolean; icon: LucideIcon; placeholder: string }
> = {
  active: {
    label: 'Approve',
    field: 'Approval note',
    hint: 'Optional. Sent to the customer with their welcome message.',
    required: false,
    icon: Check,
    placeholder: 'For example: documents verified in branch.',
  },
  rejected: {
    label: 'Reject',
    field: 'Rejection reason',
    hint: 'Optional. Sent to the customer with the decision.',
    required: false,
    icon: UserX,
    placeholder: 'For example: identity document was unreadable.',
  },
  suspended: {
    label: 'Suspend',
    field: 'Suspension reason',
    hint: 'Required. The customer sees this reason.',
    required: true,
    icon: Pause,
    placeholder: 'For example: unusual activity under review.',
  },
  blocked: {
    label: 'Block',
    field: 'Block reason',
    hint: 'Required. The customer sees this reason.',
    required: true,
    icon: Ban,
    placeholder: 'For example: confirmed fraud report.',
  },
};

const ACTIONS = Object.keys(ACTION_CARDS) as StatusAction[];

const EMPTY_REASONS: Record<StatusAction, string> = { active: '', rejected: '', suspended: '', blocked: '' };

export function ManageAccountModal({ customer, onClose, onDone }: { customer: Profile; onClose: () => void; onDone: (message: string) => void }) {
  const [reasons, setReasons] = useState(EMPTY_REASONS);
  const [busy, setBusy] = useState<StatusAction | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmName, setConfirmName] = useState('');

  const setReason = (status: StatusAction, value: string) => {
    setReasons((current) => ({ ...current, [status]: value }));
  };

  const runStatus = async (status: StatusAction) => {
    setError(null);
    const reason = reasons[status].trim();
    const card = ACTION_CARDS[status];
    if (card.required && !reason) {
      setError(`Write a ${card.field.toLowerCase()} before you ${card.label.toLowerCase()} this account.`);
      return;
    }
    setBusy(status);
    const { error: rpcError } = await supabase.rpc('admin_set_account_status', {
      p_user_id: customer.id,
      p_status: status,
      p_reason: reason || null,
    });
    setBusy(null);
    if (rpcError) {
      setError(`We could not update this account. ${rpcError.message.includes('reason') ? 'A reason is required.' : 'Please try again.'}`);
      return;
    }
    setReasons(EMPTY_REASONS);
    onDone(`${customer.full_name}'s account has been ${ACTION_DONE[status]}. The customer has been notified.`);
  };

  const runDelete = async () => {
    setBusy('delete');
    setError(null);
    const { data, error: invokeError } = await supabase.functions.invoke('admin-delete-account', {
      body: { userId: customer.id },
    });
    setBusy(null);
    if (invokeError) {
      setError(await readFunctionError(invokeError, 'The account could not be deleted. Please try again.'));
      return;
    }
    if (!data?.ok) {
      setError('The account could not be deleted. Please try again.');
      return;
    }
    onDone(`${customer.full_name}'s account and records have been permanently deleted.`);
  };

  return (
    <Modal title={`Manage account: ${customer.full_name}`} onClose={onClose}>
      <div className="space-y-7">
        <dl className="grid grid-cols-2 gap-5 rounded-2xl bg-slate-50 p-5 text-sm">
          <div>
            <dt className="text-slate-500">Current status</dt>
            <dd className="mt-1">
              <StatusPill status={customer.status} />
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Account number</dt>
            <dd className="mt-1 font-mono font-semibold text-slate-900">{formatAccountNumber(customer.account_number)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd className="mt-1 break-all font-medium text-slate-900">{customer.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Opened</dt>
            <dd className="mt-1 font-medium text-slate-900">{formatDate(customer.created_at)}</dd>
          </div>
          {customer.status_reason && (
            <div className="col-span-2">
              <dt className="text-slate-500">Last reason on file</dt>
              <dd className="mt-1 text-slate-900">{customer.status_reason}</dd>
            </div>
          )}
        </dl>

        <div className="grid gap-4 sm:grid-cols-2">
          {ACTIONS.map((status) => {
            const card = ACTION_CARDS[status];
            const Icon = card.icon;
            const current = customer.status === status;
            const buttonStyle =
              status === 'active'
                ? buttonVariants.primary
                : status === 'suspended'
                  ? `${buttonBase} bg-amber-400 text-slate-950 hover:bg-amber-300`
                  : status === 'blocked'
                    ? buttonVariants.dark
                    : buttonVariants.outline;
            return (
              <section key={status} className="flex flex-col gap-4 rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <Icon className="h-4 w-4" aria-hidden />
                  {card.label}
                </div>
                <Field label={card.field} hint={card.hint}>
                  <textarea
                    className={`${inputClass} min-h-20 resize-y`}
                    maxLength={500}
                    placeholder={card.placeholder}
                    value={reasons[status]}
                    onChange={(event) => setReason(status, event.target.value)}
                    disabled={busy !== null}
                  />
                </Field>
                <button
                  type="button"
                  disabled={current || busy !== null}
                  onClick={() => runStatus(status)}
                  className={`${buttonStyle} mt-auto`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {current ? `Already ${ACTION_DONE[status]}` : busy === status ? 'Saving...' : card.label}
                </button>
              </section>
            );
          })}
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <section className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50/60 p-5">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden />
            <div>
              <p className="font-semibold text-rose-800">Danger zone</p>
              <p className="text-sm text-rose-700">Deleting removes the login, profile, balance, transactions and ID document. This cannot be undone.</p>
            </div>
          </div>
          {!confirmingDelete ? (
            <button type="button" onClick={() => setConfirmingDelete(true)} disabled={busy !== null} className={buttonVariants.danger}>
              <Trash2 className="h-4 w-4" aria-hidden />
              Delete account
            </button>
          ) : (
            <div className="space-y-4">
              <Field label={`Type ${customer.full_name} to confirm`}>
                <input className={inputClass} value={confirmName} onChange={(event) => setConfirmName(event.target.value)} autoComplete="off" />
              </Field>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={runDelete}
                  disabled={confirmName.trim() !== customer.full_name || busy !== null}
                  className={buttonVariants.danger}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {busy === 'delete' ? 'Deleting...' : 'Permanently delete'}
                </button>
                <button type="button" onClick={() => setConfirmingDelete(false)} className={buttonVariants.outline}>
                  Keep account
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
