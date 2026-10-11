import { Alert, Button, Group, List, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconPlayerPlay } from '@tabler/icons-react';
import { useAppStore } from '../store';
import { Section } from './Section';

/** Run (SPEC §4.7): re-reads the files, validates, and shows every problem at once if validation fails. */
export function RunPanel() {
  const run = useAppStore((state) => state.run);
  const running = useAppStore((state) => state.running);
  const failures = useAppStore((state) => state.runFailures);
  const folder = useAppStore((state) => state.folder);
  return (
    <Section step={7} title="Run" testId="run-panel" description="The files are read again when you click Run, so recent edits are used.">
      <Stack gap="md">
        {failures && (
          <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="The comparison can't run yet" data-testid="run-failures">
            <List size="sm" spacing={4}>
              {failures.map((message) => (
                <List.Item key={message} data-testid="run-failure">
                  {message}
                </List.Item>
              ))}
            </List>
          </Alert>
        )}
        <Group>
          <Button size="md" leftSection={<IconPlayerPlay size={18} />} onClick={() => void run()} loading={running} disabled={!folder}>
            Run
          </Button>
          {!folder && (
            <Text size="sm" c="dimmed">
              Choose a folder to begin.
            </Text>
          )}
        </Group>
      </Stack>
    </Section>
  );
}
