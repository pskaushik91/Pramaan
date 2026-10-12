import { Alert, Badge, Button, Group, List, Modal, Radio, Stack, Text, Title } from '@mantine/core';
import { IconDeviceFloppy, IconSettings, IconUpload } from '@tabler/icons-react';
import { useRef, useState } from 'react';
import { sameName } from '../../engine';
import type { SavedSetup } from '../state/setup';
import { useAppStore } from '../store';

/** When a saved setup was saved, for the list and the load pop-up: the file's modification time, in local time. */
function savedAt(setup: SavedSetup): string {
  return new Date(setup.lastModified).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Saved setups (SPEC §4.9, decision F22): the folder's setup files, Load setup (also from disk) and Save setup, which
 * keeps one setup file in the folder and overwrites it without asking.
 */
export function SetupFiles() {
  const listing = useAppStore((state) => state.listing);
  const notice = useAppStore((state) => state.setupNotice);
  const inUse = useAppStore((state) => state.setupInUse);
  const loadSavedSetup = useAppStore((state) => state.loadSavedSetup);
  const loadSetupText = useAppStore((state) => state.loadSetupText);
  const saveSetup = useAppStore((state) => state.saveSetup);
  const dismiss = useAppStore((state) => state.dismissSetupNotice);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const setups = listing?.setups ?? [];

  const pickedFromDisk = async (files: FileList | null) => {
    const file = files?.[0];
    if (fileInput.current) fileInput.current.value = '';
    if (file) loadSetupText(await file.text(), file.name);
  };

  const save = async () => {
    setSaving(true);
    await saveSetup();
    setSaving(false);
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center">
        <Stack gap={2}>
          <Title order={4} fz="sm" fw={600}>
            Saved setups
          </Title>
          <Text size="xs" c="dimmed">
            Save setup keeps one setup file in this folder and replaces it each time. Pramaan offers to load it when the folder is chosen.
          </Text>
        </Stack>
        <Group gap="xs">
          <Button size="xs" variant="default" leftSection={<IconUpload size={14} />} onClick={() => fileInput.current?.click()}>
            Load setup from disk
          </Button>
          <Button size="xs" variant="light" leftSection={<IconDeviceFloppy size={14} />} onClick={() => void save()} loading={saving}>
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
      {setups.length === 0 ? (
        <Text size="sm" c="dimmed">
          No saved setup in this folder.
        </Text>
      ) : (
        <List spacing={6} size="sm" center icon={<IconSettings size={14} />} data-testid="saved-setups">
          {setups.map((setup) => (
            <List.Item key={setup.name} data-testid="saved-setup" data-name={setup.name}>
              <Group gap="sm" wrap="nowrap">
                <Text size="sm">{setup.name}</Text>
                <Text size="xs" c="dimmed">
                  saved {savedAt(setup)}
                </Text>
                {inUse !== null && sameName(inUse, setup.name) && (
                  <Badge size="xs" variant="light" color="indigo" tt="none" data-testid="setup-in-use">
                    In use
                  </Badge>
                )}
                <Button size="compact-xs" variant="light" onClick={() => void loadSavedSetup(setup.name)} aria-label={`Load ${setup.name}`}>
                  Load
                </Button>
              </Group>
            </List.Item>
          ))}
        </List>
      )}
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
    </Stack>
  );
}

/**
 * The load pop-up (decision F22): when a chosen folder holds a saved setup, asks whether to load it; when it holds
 * several, asks which one, newest first.
 */
export function LoadSetupPopup() {
  const offer = useAppStore((state) => state.setupOffer);
  const loadSavedSetup = useAppStore((state) => state.loadSavedSetup);
  const dismiss = useAppStore((state) => state.dismissSetupOffer);
  const [chosen, setChosen] = useState<string | null>(null);
  const setups = offer ?? [];
  const selected = setups.find((setup) => setup.name === chosen) ?? setups[0];

  return (
    <Modal opened={setups.length > 0} onClose={dismiss} title="Load a saved setup?" centered data-testid="setup-offer">
      <Stack>
        {setups.length === 1 ? (
          <Text size="sm">
            This folder has a saved setup, <b>{setups[0]!.name}</b> (saved {savedAt(setups[0]!)}). Do you want to load it?
          </Text>
        ) : (
          <>
            <Text size="sm">This folder has {setups.length} saved setups. Choose the one to load.</Text>
            <Radio.Group value={selected?.name ?? null} onChange={setChosen} aria-label="Saved setups">
              <Stack gap="xs">
                {setups.map((setup) => (
                  <Radio key={setup.name} value={setup.name} label={setup.name} description={`Saved ${savedAt(setup)}`} />
                ))}
              </Stack>
            </Radio.Group>
          </>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={dismiss}>
            Not now
          </Button>
          <Button
            onClick={() => {
              if (!selected) return;
              setChosen(null);
              void loadSavedSetup(selected.name);
            }}
          >
            Load setup
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
