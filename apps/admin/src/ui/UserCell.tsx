import { Link } from 'react-router';
import { tr } from '@/i18n';

interface UserLike {
  id: string;
  username: string;
  displayName: string | null;
  avatar?: string | null;
}

export function Avatar({ user, size = 28 }: { user: UserLike; size?: number }) {
  const letter = (user.displayName ?? user.username).trim().charAt(0).toUpperCase() || '?';
  return user.avatar ? (
    <img
      src={user.avatar}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-full bg-raised object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full bg-raised text-xs font-medium text-muted"
      style={{ width: size, height: size }}
    >
      {letter}
    </span>
  );
}

export function UserCell({ user, link = true }: { user: UserLike | null; link?: boolean }) {
  if (!user) return <span className="text-faint">{tr('deleted')}</span>;
  const body = (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar user={user} />
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink">
          {user.displayName ?? user.username}
        </span>
        <span className="block truncate text-xs text-faint">@{user.username}</span>
      </span>
    </span>
  );
  return link ? (
    <Link to={`/users/${user.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
      {body}
    </Link>
  ) : (
    body
  );
}
