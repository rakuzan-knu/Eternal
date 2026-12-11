import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RestrictUserDto, RestrictionView } from '@social-network/shared-contracts';
import {
  RESTRICTION_PERMISSION,
  RESTRICTION_TYPES,
  type RestrictionDuration,
  type RestrictionType,
} from '@social-network/shared-permissions';
import { useEffect, useState } from 'react';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { DURATION_LABEL, RESTRICTION_LABEL } from '@/lib/labels';
import { useStepUp } from '@/lib/stepUp';
import { SelectField } from '@/ui/Field';
import { toast } from '@/ui/Toast';
import { ReasonDialog } from './ReasonDialog';
import { tr } from '@/i18n';

export function invalidateUser(client: ReturnType<typeof useQueryClient>, userId: string) {
  void client.invalidateQueries({ queryKey: ['admin', 'user', userId] });
  void client.invalidateQueries({ queryKey: ['admin', 'users'] });
  void client.invalidateQueries({ queryKey: ['admin', 'restrictions'] });
  void client.invalidateQueries({ queryKey: ['overview'] });
}

export function RestrictDialog({
  userId,
  username,
  open,
  onClose,
}: {
  userId: string;
  username: string;
  open: boolean;
  onClose: () => void;
}) {
  const { can, me } = useAccess();
  const client = useQueryClient();
  const types = RESTRICTION_TYPES.filter((type) => can(RESTRICTION_PERMISSION[type]));
  const durations = me?.limits.restrictionDurations ?? [];
  const [type, setType] = useState<RestrictionType>(types[0] ?? 'POST');
  const [duration, setDuration] = useState<RestrictionDuration>('24h');

  useEffect(() => {
    if (!open) return;
    if (!types.includes(type) && types[0]) setType(types[0]);
    if (!durations.includes(duration) && durations[0]) setDuration(durations[0]);
  }, [open, types, durations, type, duration]);

  const mutation = useMutation({
    mutationFn: (dto: RestrictUserDto) => api.post(`/admin/users/${userId}/restrictions`, dto),
    onSuccess: () => {
      toast(tr('Restriction applied'));
      invalidateUser(client, userId);
    },
  });

  return (
    <ReasonDialog
      open={open}
      title={tr('Restrict user')}
      description={tr('@{{v0}} will be notified with the reason and duration.', { v0: username })}
      confirmLabel={tr('Restrict')}
      onClose={onClose}
      onConfirm={(reason) => mutation.mutateAsync({ type, duration, reason })}
    >
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label={tr('What to block')}
          value={type}
          onChange={(e) => setType(e.target.value as RestrictionType)}
          options={types.map((value) => ({ value, label: RESTRICTION_LABEL[value] }))}
        />
        <SelectField
          label={tr('Duration')}
          value={duration}
          onChange={(e) => setDuration(e.target.value as RestrictionDuration)}
          options={durations.map((value) => ({ value, label: DURATION_LABEL[value] }))}
        />
      </div>
    </ReasonDialog>
  );
}

export function BanDialog({
  userId,
  username,
  open,
  onClose,
}: {
  userId: string;
  username: string;
  open: boolean;
  onClose: () => void;
}) {
  const { can, me } = useAccess();
  const stepUp = useStepUp();
  const client = useQueryClient();
  const durations = (me?.limits.banDurations ?? []).filter(
    (value) => value !== 'permanent' || can('user.ban.permanent'),
  );
  const [duration, setDuration] = useState<RestrictionDuration>('7d');

  useEffect(() => {
    if (open && !durations.includes(duration) && durations[0]) setDuration(durations[0]);
  }, [open, durations, duration]);

  const mutation = useMutation({
    mutationFn: ({ reason }: { reason: string }) =>
      duration === 'permanent'
        ? stepUp(() => api.post(`/admin/users/${userId}/ban`, { reason }))
        : api.post(`/admin/users/${userId}/temp-ban`, { duration, reason }),
    onSuccess: () => {
      toast(tr('User banned'));
      invalidateUser(client, userId);
    },
  });

  return (
    <ReasonDialog
      open={open}
      danger
      title={tr('Ban account')}
      description={tr('@{{v0}} will be signed out on all devices.', { v0: username })}
      confirmLabel={tr('Ban')}
      onClose={onClose}
      onConfirm={(reason) => mutation.mutateAsync({ reason })}
    >
      <SelectField
        label={tr('Duration')}
        value={duration}
        onChange={(e) => setDuration(e.target.value as RestrictionDuration)}
        options={durations.map((value) => ({ value, label: DURATION_LABEL[value] }))}
        hint={
          duration === 'permanent'
            ? tr('A permanent ban requires sign-in verification.')
            : undefined
        }
      />
    </ReasonDialog>
  );
}

export function RevokeRestrictionDialog({
  restriction,
  onClose,
}: {
  restriction: RestrictionView | null;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/admin/restrictions/${id}/revoke`, { reason }),
    onSuccess: () => {
      toast(tr('Restriction lifted'));
      if (restriction) invalidateUser(client, restriction.userId);
    },
  });
  return (
    <ReasonDialog
      open={restriction !== null}
      presets={false}
      title={tr('Lift restriction early')}
      description={
        restriction
          ? tr('{{v0}} for @{{v1}}', {
              v0: RESTRICTION_LABEL[restriction.type],
              v1: restriction.user.username,
            })
          : undefined
      }
      confirmLabel={tr('Lift')}
      onClose={onClose}
      onConfirm={(reason) => mutation.mutateAsync({ id: restriction!.id, reason })}
    />
  );
}
