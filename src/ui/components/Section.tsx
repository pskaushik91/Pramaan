import { Badge, Group, Paper, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';

/** One numbered section of the setup screen. */
export function Section({ step, title, description, actions, children, testId, dataAttributes }: {
  step: number;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  testId?: string;
  dataAttributes?: Record<`data-${string}`, string | number>;
}) {
  return (
    <Paper withBorder p="xl" shadow="xs" component="section" aria-label={title} data-testid={testId} {...dataAttributes}>
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Group gap="sm" align="flex-start" wrap="nowrap">
            <Badge size="lg" circle variant="light" mt={2} style={{ flexShrink: 0 }} data-testid="section-step">
              {step}
            </Badge>
            <div>
              <Title order={3} fz="lg">
                {title}
              </Title>
              {description && (
                <Text size="sm" c="dimmed" mt={2}>
                  {description}
                </Text>
              )}
            </div>
          </Group>
          {actions}
        </Group>
        {children}
      </Stack>
    </Paper>
  );
}
