import { Alert, Button, Group, List, Modal, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconDeviceFloppy, IconUpload } from '@tabler/icons-react';
import { useRef, useState } from 'react';
import { useAppStore } from '../store';
import { SavedSetupList } from './FolderPanel';

/** Saved setups (SPEC §4.9): the setup files in the folder, Load setup (also from disk) and Save setup. */
export function SetupFiles() {
  const listing = useAppStore((state) => state.listing);
  const notice = useAppStore((state) => state.setupNotice);
  const loadSavedSetup = useAppStore((state) => state.loadSavedSetup);
  const loadSetupText = useAppStore((state) => state.loadSetupText);
  const dismiss = useAppStore((state) => state.dismissSetupNotice);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  const pickedFromDisk = async (files: FileList | null) => {
    const file = files?.[0];
    if (fileInput.current) fileInput.current.value = '';
    if (file) loadSetupText(await file.text(), file.name);
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center">
        <Title order={4} fz="sm" fw={600}>
          Saved setups
        </Title>
        <Group gap="xs">
          <Button size="xs" variant="default" leftSection={<IconUpload size={14} />} onClick={() => fileInput.current?.click()}>
            Load setup from disk
          </Button>
          <Button size="xs" variant="light" leftSection={<IconDeviceFloppy size={14} />} onClick={() => setSaving(true)}>
            Save setup
          </Button>
        </Group>
      </Group>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="setup-file-input"
        onChange={(event) => void pickedFromDisk(event.currentTarget.files)}
      />
      <SavedSetupList setups={listing?.setups ?? []} onLoad={(name) => void loadSavedSetup(name)} />
      {notice && (
        <Alert
          color={notice.tone === 'error' ? 'red' : notice.tone === 'warning' ? 'orange' : 'indigo'}
          variant="light"
          withCloseButton
          onClose={dismiss}
          data-testid="setup-notice"
          data-tone={notice.tone}
        >
          <Text size="sm">{notice.title}</Text>
          {notice.items && (
            <List size="sm" mt={4} data-testid="not-restored">
              {notice.items.map((item) => (
                <List.Item key={item}>{item}</List.Item>
              ))}
            </List>
          )}
        </Alert>
      )}
      <SaveSetupModal opened={saving} onClose={() => setSaving(false)} />
    </Stack>
  );
}

function SaveSetupModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const saveSetup = useAppStore((state) => state.saveSetup);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setError(null);
    setConfirming(null);
    onClose();
  };

  const save = async (overwrite: boolean) => {
    setBusy(true);
    const result = await saveSetup(name, overwrite);
    setBusy(false);
    if (result.status === 'invalid') setError(result.message);
    else if (result.status === 'exists') setConfirming(result.fileName);
    else close();
  };

  return (
    <Modal opened={opened} onClose={close} title={confirming ? 'Replace the saved setup?' : 'Save setup'} centered>
      {confirming ? (
        <Stack>
          <Text size="sm">A setup named {confirming} already exists in the folder. Do you want to overwrite it?</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              Cancel
            </Button>
            <Button color="red" onClick={() => void save(true)} loading={busy}>
              Overwrite
            </Button>
          </Group>
        </Stack>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(false);
          }}
        >
          <Stack>
            <TextInput
              label="Setup name"
              description="Saved as <name>.pramaan.json. It holds file and sheet names and settings only, never data."
              value={name}
              onChange={(event) => {
                setName(event.currentTarget.value);
                setError(null);
              }}
              error={error}
              data-autofocus
            />
            <Group justify="flex-end">
              <Button variant="default" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Save
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
