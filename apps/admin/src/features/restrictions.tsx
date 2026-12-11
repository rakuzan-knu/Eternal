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
      toast('Ограничение выдано');
      invalidateUser(client, userId);
    },
  });

  return (
    <ReasonDialog
      open={open}
      title="Ограничить пользователя"
      description={`@${username} получит уведомление с причиной и сроком.`}
      confirmLabel="Ограничить"
      onClose={onClose}
      onConfirm={(reason) => mutation.mutateAsync({ type, duration, reason })}
    >
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Что запретить"
          value={type}
          onChange={(e) => setType(e.target.value as RestrictionType)}
          options={types.map((value) => ({ value, label: RESTRICTION_LABEL[value] }))}
        />
        <SelectField
          label="Срок"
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
      toast('Пользователь заблокирован');
      invalidateUser(client, userId);
    },
  });

  return (
    <ReasonDialog
      open={open}
      danger
      title="Заблокировать аккаунт"
      description={`@${username} будет разлогинен на всех устройствах.`}
      confirmLabel="Заблокировать"
      onClose={onClose}
      onConfirm={(reason) => mutation.mutateAsync({ reason })}
    >
      <SelectField
        label="Срок"
        value={duration}
        onChange={(e) => setDuration(e.target.value as RestrictionDuration)}
        options={durations.map((value) => ({ value, label: DURATION_LABEL[value] }))}
        hint={duration === 'permanent' ? 'Бессрочный бан требует подтверждения входа.' : undefined}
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
      toast('Ограничение снято');
      if (restriction) invalidateUser(client, restriction.userId);
    },
  });
  return (
    <ReasonDialog
      open={restriction !== null}
      presets={false}
      title="Снять ограничение досрочно"
      description={
        restriction
          ? `${RESTRICTION_LABEL[restriction.type]} для @${restriction.user.username}`
          : undefined
      }
      confirmLabel="Снять"
      onClose={onClose}
      onConfirm={(reason) => mutation.mutateAsync({ id: restriction!.id, reason })}
    />
  );
}
