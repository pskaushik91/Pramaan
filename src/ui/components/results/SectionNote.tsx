import { Box, Group, Paper, Stack, Text } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';
import { Fragment, type ReactNode } from 'react';
import { useLabelTitle } from '../../labelTitle';

/**
 * The info box above a results section's table (decision F29): an optional title, a short text, and an optional guide
 * to the table's columns, one term and its meaning per line.
 */
export function SectionNote({
  title,
  children,
  guide,
  testId,
}: {
  title?: string;
  children: ReactNode;
  guide?: { term: string; text: string }[];
  testId: string;
}) {
  const labelTitle = useLabelTitle();
  return (
    <Paper withBorder radius="md" px="md" py="sm" mb="sm" data-testid={testId}>
      <Group align="flex-start" gap="sm" wrap="nowrap">
        <IconInfoCircle size={20} color="var(--mantine-color-indigo-6)" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden />
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          {title && (
            <Text fw={600} title={labelTitle(title)} data-testid="section-note-title">
              {title}
            </Text>
          )}
          <Text size="sm" c="dimmed" data-testid="section-note-text">
            {children}
          </Text>
          {guide && (
            <Box
              mt={6}
              pt={8}
              style={{
                borderTop: '1px solid var(--mantine-color-default-border)',
                display: 'grid',
                gridTemplateColumns: 'max-content minmax(0, 1fr)',
                columnGap: 'var(--mantine-spacing-lg)',
                rowGap: 4,
              }}
            >
              {guide.map((item) => (
                <Fragment key={item.term}>
                  <Text size="sm" fw={500} c="gray.7" data-testid="section-note-term">
                    {item.term}
                  </Text>
                  <Text size="sm" c="dimmed" title={labelTitle(item.text)} data-testid="section-note-definition">
                    {item.text}
                  </Text>
                </Fragment>
              ))}
            </Box>
          )}
        </Stack>
      </Group>
    </Paper>
  );
}
