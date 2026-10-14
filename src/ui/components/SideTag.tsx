import { Badge, Group } from '@mantine/core';
import { IconFileSpreadsheet } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useLabelTitle } from '../labelTitle';
import type { SideKey } from '../state/setup';

/**
 * A side's label shown next to a role word (decision F27): in the setup sections that name a side and in the Run
 * settings pair tables, so a user sees which file each role stands for, also after a Swap. The full label shows on
 * hover when the label is shortened (SPEC §2).
 */
export function SideTag({ side, label }: { side: SideKey; label: string }) {
  const labelTitle = useLabelTitle();
  return (
    <Badge
      component="span"
      variant="light"
      color="gray"
      tt="none"
      fw={500}
      leftSection={<IconFileSpreadsheet size={12} />}
      title={labelTitle(label)}
      data-testid="side-tag"
      data-side={side}
      style={{ flexShrink: 0, maxWidth: '100%' }}
    >
      {label}
    </Badge>
  );
}

/**
 * A role word with its side's label after it; just the role word while the label is unknown. `id` goes on the role
 * word alone, so a control labelled by it keeps its role-word name.
 */
export function RoleWithTag({ children, side, label, id }: { children: ReactNode; side: SideKey; label: string | null | undefined; id?: string }) {
  return (
    <Group component="span" gap={8} wrap="wrap" style={{ display: 'inline-flex', rowGap: 4 }}>
      <span id={id}>{children}</span>
      {label && <SideTag side={side} label={label} />}
    </Group>
  );
}
