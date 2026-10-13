import { Alert, Button, Group, List, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconDeviceFloppy, IconPlayerPlay } from '@tabler/icons-react';
import { useState } from 'react';
import { useAppStore } from '../store';
import { Section } from './Section';

/**
 * Run (SPEC §4.7): re-reads the files, validates, and shows every problem at once if validation fails. Save setup
 * (SPEC §4.9, decision F22) sits next to Run, where the setup is complete (decision F25).
 */
export function RunPanel() {
  const run = useAppStore((state) => state.run);
  const running = useAppStore((state) => state.running);
  const failures = useAppStore((state) => state.runFailures);
  const folder = useAppStore((state) => state.folder);
  const saveSetup = useAppStore((state) => state.saveSetup);
  const notice = useAppStore((state) => state.saveNotice);
  const dismiss = useAppStore((state) => state.dismissSaveNotice);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    await saveSetup();
    setSaving(false);
  };

  return (
    <Section
      step={7}
      title="Run"
      testId="run-panel"
      description="The files are read again when you click Run, so recent edits are used. Save setup keeps this setup in the folder, replacing the folder's saved setup."
    >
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
          <Button size="md" variant="default" leftSection={<IconDeviceFloppy size={18} />} onClick={() => void save()} loading={saving} disabled={!folder}>
            Save setup
          </Button>
          {!folder && (
            <Text size="sm" c="dimmed">
              Choose a folder to begin.
            </Text>
          )}
        </Group>
        {notice && (
          <Alert
            color={notice.tone === 'error' ? 'red' : 'indigo'}
            variant="light"
            withCloseButton
            onClose={dismiss}
            data-testid="save-setup-notice"
            data-tone={notice.tone}
          >
            <Text size="sm">{notice.title}</Text>
          </Alert>
        )}
      </Stack>
    </Section>
  );
}
