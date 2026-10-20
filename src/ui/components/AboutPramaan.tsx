import { Button, Modal, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconPlayerPlay } from '@tabler/icons-react';
import demoPoster from '../assets/pramaan-demo-poster.jpg';
import demoVideo from '../assets/pramaan-demo.mp4';

/**
 * About Pramaan (decision F32): a button in the header that plays the product demo in a dialog. The video is bundled
 * with the app, so it loads from the app's own files (EX-10), and only when the dialog opens. Closing the dialog
 * unmounts the video, which stops it.
 */
export function AboutPramaan() {
  const [opened, { open, close }] = useDisclosure(false);
  return (
    <>
      <Button variant="light" leftSection={<IconPlayerPlay size={16} />} onClick={open} data-testid="about-button">
        About Pramaan
      </Button>
      <Modal opened={opened} onClose={close} title="About Pramaan" size={1040} centered>
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            Pramaan compares a Comparison sheet with a Reference sheet, row by row on a key, and exports the differences to
            Excel. This short demo shows a comparison from start to finish.
          </Text>
          <video
            src={demoVideo}
            poster={demoPoster}
            controls
            autoPlay
            muted
            playsInline
            aria-label="Pramaan demo video"
            data-testid="about-video"
            // The whole dialog fits the window, controls included: the video's height is capped at what the window
            // leaves after the dialog's margins, title and text, and its width follows at 16:9.
            style={{
              display: 'block',
              width: 'auto',
              maxWidth: '100%',
              maxHeight: 'calc(90dvh - 190px)',
              aspectRatio: '16 / 9',
              margin: '0 auto',
              borderRadius: 8,
              background: 'black',
            }}
          />
        </Stack>
      </Modal>
    </>
  );
}
