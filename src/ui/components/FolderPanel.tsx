import { Alert, Button, Group, Stack, Table, Text, ThemeIcon, Tooltip } from '@mantine/core';
import { IconAlertTriangle, IconFileSpreadsheet, IconFolderOpen, IconInfoCircle, IconRefresh } from '@tabler/icons-react';
import { UNREADABLE_MESSAGE } from '../../engine';
import { folderLabels } from '../../folder';
import { useAppStore } from '../store';
import { Section } from './Section';
import { LoadSetupPopup, SetupFiles } from './SetupFiles';

/** Choose folder (SPEC §4.1): the chosen folder, its files and sheets, and the saved setups. */
export function FolderPanel() {
  const folder = useAppStore((state) => state.folder);
  const listing = useAppStore((state) => state.listing);
  const scanning = useAppStore((state) => state.scanning);
  const scans = useAppStore((state) => state.scans);
  const notice = useAppStore((state) => state.folderNotice);
  const chooseFolder = useAppStore((state) => state.chooseFolder);
  const refreshFolder = useAppStore((state) => state.refreshFolder);
  const offering = useAppStore((state) => state.setupOffer !== null);
  const labels = folder ? folderLabels(folder.mode) : null;

  return (
    <Section
      step={1}
      title="Choose folder"
      testId="folder-panel"
      dataAttributes={{ 'data-scans': scans, 'data-setup-offer': String(offering) }}
      description="Pick the local folder that holds the Comparison and Reference files. Choosing it gives Pramaan view-only access. Pramaan reads them in this browser and never sends them anywhere."
      actions={
        <Group gap="sm">
          {labels && (
            <Button variant="default" leftSection={<IconRefresh size={16} />} onClick={() => void refreshFolder()} loading={scanning}>
              {labels.refresh}
            </Button>
          )}
          <Button leftSection={<IconFolderOpen size={16} />} onClick={() => void chooseFolder()} variant={folder ? 'light' : 'filled'}>
            Choose folder
          </Button>
        </Group>
      }
    >
      {notice && (
        <Alert color="red" icon={<IconAlertTriangle size={18} />}>
          {notice.title}
        </Alert>
      )}
      {labels?.note && (
        <Alert color="gray" variant="light" icon={<IconInfoCircle size={18} />} data-testid="read-only-note">
          {labels.note}
        </Alert>
      )}
      {!folder && !notice && (
        <Text size="sm" c="dimmed">
          No folder chosen yet.
        </Text>
      )}
      {folder && listing && (
        <Stack gap="lg">
          <Group gap="xs">
            <Text size="sm" c="dimmed">
              Folder
            </Text>
            <Text size="sm" fw={600} data-testid="folder-name">
              {folder.name}
            </Text>
          </Group>
          <Table verticalSpacing="xs" highlightOnHover data-testid="folder-files" aria-label="Files in the folder">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>File</Table.Th>
                <Table.Th>Sheets</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {listing.files.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={2}>
                    <Text size="sm" c="dimmed">
                      No Excel or CSV files at the top level of this folder.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
              {listing.files.map((file) => (
                <Table.Tr key={file.name} data-testid="folder-file" data-name={file.name} data-readable={file.readable}>
                  <Table.Td>
                    <Group gap="xs" wrap="nowrap">
                      <ThemeIcon size="sm" variant="light" color={file.readable ? 'indigo' : 'gray'}>
                        <IconFileSpreadsheet size={14} />
                      </ThemeIcon>
                      <Text size="sm" c={file.readable ? undefined : 'dimmed'}>
                        {file.name}
                      </Text>
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    {file.readable ? (
                      <Text size="sm" c="dimmed" data-testid="sheet-count">
                        {file.sheetNames.length === 1 ? '1 sheet' : `${file.sheetNames.length} sheets`}
                      </Text>
                    ) : (
                      <Tooltip label="The file is password-protected or damaged, so it can't be selected.">
                        <Text size="sm" c="red.7" w="fit-content">
                          {UNREADABLE_MESSAGE}
                        </Text>
                      </Tooltip>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <SetupFiles />
        </Stack>
      )}
      <LoadSetupPopup />
    </Section>
  );
}
