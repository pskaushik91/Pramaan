import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { fullTextOf, screenLabels, sideLabels } from '../state/labels';
import { useAppStore } from '../store';

/** The duplicate confirmation pop-up (SPEC §6.5): the message and two buttons, and nothing else. */
export function DuplicatePopup() {
  const popup = useAppStore((state) => state.popup);
  const proceed = useAppStore((state) => state.proceed);
  const cancel = useAppStore((state) => state.cancelPopup);
  return (
    <Modal opened={popup !== null} onClose={cancel} withCloseButton={false} centered size="md" aria-label="Duplicate keys">
      <Stack gap="lg" p="xs" data-testid="duplicate-popup">
        <Text data-testid="duplicate-popup-text" title={popup ? fullTextOf(popup.text, screenLabels(popup.setup), sideLabels(popup.setup)) : undefined}>
          {popup?.text}
        </Text>
        <Group justify="flex-end">
          <Button onClick={proceed}>Proceed</Button>
          <Button variant="default" onClick={cancel}>
            Cancel
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
