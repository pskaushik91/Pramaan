import { Alert, Box, Container, Group, Stack, Text, Title } from '@mantine/core';
import { IconAlertTriangle, IconScale } from '@tabler/icons-react';
import { useLayoutEffect } from 'react';
import { UNSUPPORTED_BROWSER_MESSAGE } from '../folder';
import { AboutPramaan } from './components/AboutPramaan';
import { PramaanMcp } from './components/PramaanMcp';
import { DuplicatePopup } from './components/DuplicatePopup';
import { DuplicateReview } from './components/DuplicateReview';
import { FilesPanel } from './components/FilesPanel';
import { FiltersPanel } from './components/FiltersPanel';
import { FolderPanel } from './components/FolderPanel';
import { ExampleKey } from './components/ExampleKey';
import { KeyCheckPanel } from './components/KeyCheckPanel';
import { PairsTable } from './components/PairsTable';
import { ResultsView } from './components/ResultsView';
import { RunPanel } from './components/RunPanel';
import { Section } from './components/Section';
import { AggregationPanel, SettingsPanel } from './components/SettingsPanels';
import { useSetupNames } from './hooks';
import { LabelTitleProvider } from './labelTitle';
import { useAppStore } from './store';

export function App() {
  const support = useAppStore((state) => state.support);
  const screen = useAppStore((state) => state.screen);
  return (
    <Box bg="var(--mantine-color-gray-0)" mih="100vh">
      <Box component="header" bg="white" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
        <Container size="lg" py="md">
          <Group justify="space-between" gap="sm">
            <Group gap="sm">
              <IconScale size={28} color="var(--mantine-color-indigo-6)" aria-hidden />
              <div>
                <Title order={1} fz={22} lh={1.1}>
                  Pramaan
                </Title>
                <Text size="xs" c="dimmed">
                  Reference vs Comparison data compare · runs entirely in your browser
                </Text>
              </div>
            </Group>
            <Group gap="xs">
              <PramaanMcp />
              <AboutPramaan />
            </Group>
          </Group>
        </Container>
      </Box>
      <Container size="lg" py="xl" component="main">
        {support === 'unsupported' ? (
          <Alert color="red" icon={<IconAlertTriangle size={20} />} data-testid="unsupported-browser">
            {UNSUPPORTED_BROWSER_MESSAGE}
          </Alert>
        ) : screen === 'results' ? (
          <ResultsView />
        ) : (
          <SetupScreen />
        )}
      </Container>
      <DuplicatePopup />
      <DuplicateReview />
    </Box>
  );
}

/** The setup screen (SPEC §4): one page, its sections in the spec's order. */
function SetupScreen() {
  // Back to setup opens the setup screen at the top, not at the results screen's scroll position (F21).
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, []);
  const names = useSetupNames();
  return (
    <LabelTitleProvider names={names}>
      <Stack gap="lg">
        <FolderPanel />
        <FilesPanel />
        <FiltersPanel />
        <Section step={4} title="Key Pairs" testId="key-pairs-panel" description="Pairs of headers that build the composite key, in key part order.">
          <PairsTable table="keyPairs" />
          <ExampleKey />
          <KeyCheckPanel />
        </Section>
        <AggregationPanel />
        <Section step={6} title="Compare Pairs" testId="compare-pairs-panel" description="Pairs of headers whose values are compared, in results column order.">
          <PairsTable table="comparePairs" />
        </Section>
        <SettingsPanel />
        <RunPanel />
      </Stack>
    </LabelTitleProvider>
  );
}
