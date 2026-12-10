import {
  ActionIcon,
  Anchor,
  Badge,
  Box,
  Button,
  Code,
  CopyButton,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Tabs,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import {
  IconBrandGithub,
  IconBrandNpm,
  IconCertificate,
  IconCheck,
  IconCopy,
  IconCpu,
  IconExternalLink,
  IconFileExport,
  IconFolderCheck,
  IconGitCompare,
  IconLicense,
  IconListCheck,
  IconLock,
  IconMessage2,
  IconPackage,
  IconPlugConnected,
  IconRepeat,
  IconScale,
  IconShieldCheck,
  IconSparkles,
  IconTerminal2,
  IconTestPipe,
  type Icon,
} from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';

/**
 * Pramaan MCP (decision F36): a button in the header that opens a dialog about Pramaan MCP, the local MCP server that
 * runs this app's engine for AI agents. Four tabs: Overview (deterministic comparison, the formats, what it is for,
 * highlights), Install (per client), Use it (example prompts, how a comparison goes, CI) and Where to find it (the exact
 * address of every live listing, and the licence). Commands and wording come from the pramaan-mcp README. The dialog
 * makes no request: links open in a new tab only when clicked, and the copy buttons write to the clipboard.
 */

const REPO = 'https://github.com/pskaushik91/pramaan-mcp';

/* ---------- Content ---------- */

const FORMATS = ['Excel (.xlsx, .xlsm, .xls)', 'CSV and delimited text', 'JSON and JSON Lines'];
const FORMATS_NEW = ['XML', 'YAML', 'Parquet', 'Fixed-width text', '.xlsb', '.ods', '.numbers'];

const USES: { icon: Icon; title: string; text: string }[] = [
  {
    icon: IconScale,
    title: 'Reconciliation',
    text: 'Ledger against statement, system against system: the matches, the mismatches per column, and the keys found on one side only.',
  },
  {
    icon: IconTestPipe,
    title: 'Differential testing',
    text: 'Check a program’s new output against a trusted baseline, file by file: a verification and eval step for code built with coding agents.',
  },
  {
    icon: IconTerminal2,
    title: 'Checks in CI',
    text: 'Run a saved Setup from the command line. The exit code is 0 when the files are the same, 1 when they differ.',
  },
];

const HIGHLIGHTS: { icon: Icon; text: string }[] = [
  { icon: IconLock, text: 'Runs on your computer and makes no network requests' },
  { icon: IconFolderCheck, text: 'Reads only the folders you allow, never changes your files' },
  { icon: IconFileExport, text: 'An Excel or JSON export of every difference' },
  { icon: IconListCheck, text: 'This app’s rules for numbers, dates, blanks, duplicate keys and errors' },
  { icon: IconRepeat, text: 'Saved Setups, and whole folders compared in one call' },
  { icon: IconLicense, text: 'Open source under the MIT licence' },
];

const CLIENTS = ['Claude Code', 'Claude Desktop', 'Cursor', 'VS Code', 'Other clients'] as const;
type Client = (typeof CLIENTS)[number];

const MCP_SERVERS_JSON = `{
  "mcpServers": {
    "pramaan": {
      "command": "npx",
      "args": ["-y", "pramaan-mcp@1", "--root", "/Users/asha/Recon"]
    }
  }
}`;

const INSTALL: Record<Client, { intro: ReactNode; code: string; label: string }[]> = {
  'Claude Code': [
    {
      intro: (
        <>
          <b>Plugin (recommended).</b> Adds the server, the compare-tables skill and two prompts, and allows the project
          folder automatically.
        </>
      ),
      code: '/plugin marketplace add pskaushik91/pramaan-mcp\n/plugin install pramaan@pramaan-mcp',
      label: 'the plugin commands',
    },
    {
      intro: (
        <>
          <b>Server only.</b> Add <Code>--scope project</Code> to share it with a team through the project’s{' '}
          <Code>.mcp.json</Code>.
        </>
      ),
      code: 'claude mcp add pramaan -- npx -y pramaan-mcp@1 --root ~/Recon',
      label: 'the Claude Code command',
    },
  ],
  'Claude Desktop': [
    {
      intro: (
        <>
          <b>Extension.</b> Download <Code>pramaan-mcp.mcpb</Code> from the{' '}
          <Anchor href={`${REPO}/releases/latest`} target="_blank" rel="noopener noreferrer">
            latest release
          </Anchor>
          , open it, and choose your allowed folders. It brings its own Node.js. <b>Or by hand</b>, in{' '}
          <Code>claude_desktop_config.json</Code> (Settings → Developer → Edit Config):
        </>
      ),
      code: MCP_SERVERS_JSON,
      label: 'the Claude Desktop configuration',
    },
  ],
  Cursor: [
    {
      intro: (
        <>
          In <Code>~/.cursor/mcp.json</Code>, or <Code>.cursor/mcp.json</Code> in a project:
        </>
      ),
      code: MCP_SERVERS_JSON,
      label: 'the Cursor configuration',
    },
  ],
  'VS Code': [
    {
      intro: (
        <>
          In <Code>.vscode/mcp.json</Code>. The project folder becomes the allowed folder:
        </>
      ),
      code: `{
  "servers": {
    "pramaan": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "pramaan-mcp@1", "--root", "\${workspaceFolder}"]
    }
  }
}`,
      label: 'the VS Code configuration',
    },
  ],
  'Other clients': [
    {
      intro: (
        <>
          <b>Windsurf</b> and <b>Gemini CLI</b> take the same <Code>mcpServers</Code> JSON as Cursor. <b>Codex CLI</b>, in{' '}
          <Code>~/.codex/config.toml</Code>:
        </>
      ),
      code: '[mcp_servers.pramaan]\ncommand = "npx"\nargs = ["-y", "pramaan-mcp@1", "--root", "/Users/asha/Recon"]',
      label: 'the Codex CLI configuration',
    },
    {
      intro: 'To see that the server starts, in any terminal:',
      code: 'npx -y pramaan-mcp@1 --help',
      label: 'the check command',
    },
  ],
};

const PROMPTS = [
  'Compare trades_q3.xlsx with ledger.xlsx in ~/Recon and tell me which trades don’t match.',
  'Which 10 trades have the largest difference in Amount?',
  'I changed the pricing code. Compare out/after/prices.json with out/before/prices.json, ignoring generated_at.',
  'Compare every file in out/candidate with out/baseline and tell me which ones changed.',
  'Export the results to Excel.',
  'Save this setup so CI can run it.',
];

const STEPS = [
  { title: 'Looks at the files', text: 'The agent lists the files and reads their headers.', tools: ['list_files', 'describe_sheet'] },
  {
    title: 'Agrees the Setup',
    text: 'Pramaan suggests the key and the columns to compare; the agent confirms the key with you when it is not sure.',
    tools: ['suggest_setup', 'check_setup'],
  },
  {
    title: 'Compares in code',
    text: 'Pramaan returns the verdict and the mismatches, exports them, and saves the Setup for next time.',
    tools: ['compare', 'compare_batch', 'get_results', 'export_results', 'save_setup'],
  },
];

const CI_COMMAND = 'npx pramaan-mcp@1 compare --setup examples/orders.pramaan-mcp.json --export json --out reports/';

/** Every live listing, with its exact address. Listings still in review are left out until they are live. */
const LISTINGS: { icon: Icon; name: string; text: string; href: string }[] = [
  {
    icon: IconBrandNpm,
    name: 'npm',
    text: 'The package, published by GitHub Actions with provenance. npx -y pramaan-mcp@1 runs the newest 1.x.',
    href: 'https://www.npmjs.com/package/pramaan-mcp',
  },
  {
    icon: IconCertificate,
    name: 'Official MCP Registry',
    text: 'Listed as io.github.pskaushik91/pramaan-mcp, the name clients and directories look it up by.',
    href: 'https://registry.modelcontextprotocol.io/?q=pramaan-mcp',
  },
  {
    icon: IconSparkles,
    name: 'Glama',
    text: 'The tools and their quality score, and a live MCP Inspector to try them.',
    href: 'https://glama.ai/mcp/servers/pskaushik91/pramaan-mcp',
  },
  {
    icon: IconPackage,
    name: 'GitHub release',
    text: 'The .mcpb extension for Claude Desktop, and the release notes.',
    href: `${REPO}/releases/latest`,
  },
  {
    icon: IconBrandGithub,
    name: 'GitHub repository',
    text: 'The source, the full README, the Claude Code plugin marketplace and issues.',
    href: REPO,
  },
];

/* ---------- Building blocks ---------- */

/** A command or configuration block with a copy button. */
function Snippet({ label, children }: { label: string; children: string }) {
  return (
    <Box pos="relative">
      <Code
        block
        fz="xs"
        bg="dark.8"
        c="gray.2"
        style={{ padding: '12px 48px 12px 14px', borderRadius: 10, whiteSpace: 'pre', overflowX: 'auto', lineHeight: 1.6 }}
        data-testid="mcp-snippet"
      >
        {children}
      </Code>
      <CopyButton value={children} timeout={1500}>
        {({ copied, copy }) => (
          <Tooltip label={copied ? 'Copied' : 'Copy'} withArrow position="left">
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={copy}
              aria-label={`Copy ${label}`}
              style={{ position: 'absolute', top: 7, right: 7, color: copied ? 'var(--mantine-color-teal-4)' : 'var(--mantine-color-gray-4)' }}
            >
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            </ActionIcon>
          </Tooltip>
        )}
      </CopyButton>
    </Box>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <Text size="xs" fw={700} tt="uppercase" c="indigo.7" style={{ letterSpacing: '0.08em' }}>
      {children}
    </Text>
  );
}

/* ---------- Tabs ---------- */

function Overview() {
  return (
    <Stack gap="lg">
      <Paper
        radius="lg"
        p="lg"
        style={{ background: 'linear-gradient(135deg, var(--mantine-color-indigo-0), var(--mantine-color-violet-0))' }}
        data-testid="mcp-deterministic"
      >
        <Group align="flex-start" wrap="nowrap" gap="md">
          <ThemeIcon size={44} radius="md" color="indigo" variant="filled" aria-hidden>
            <IconCpu size={24} />
          </ThemeIcon>
          <div>
            <Title order={3} fz={18} lh={1.25}>
              Deterministic, not generated
            </Title>
            <Text size="sm" mt={6} c="dark.6">
              Every match, mismatch and duplicate is decided by Pramaan’s tested comparison engine, the same code as this
              app, never by a language model. The same inputs always give the same result, so nothing is guessed or
              hallucinated. The agent asks and explains; the code compares.
            </Text>
          </div>
        </Group>
      </Paper>

      <Paper withBorder radius="lg" p="lg" data-testid="mcp-formats">
        <Eyebrow>Formats</Eyebrow>
        <Title order={3} fz={18} mt={6}>
          Compare any format with any other
        </Title>
        <Text size="sm" c="dimmed" mt={4}>
          An Excel ledger against a CSV export, a JSON file against a spreadsheet: every table is read the same way,
          whatever the file.
        </Text>
        <Group gap={8} mt="md">
          {FORMATS.map((format) => (
            <Badge key={format} size="lg" radius="sm" variant="light" color="indigo" tt="none" fw={600}>
              {format}
            </Badge>
          ))}
        </Group>
        <Group gap={8} mt={10} align="center">
          <Text size="xs" fw={700} c="teal.8" tt="uppercase" style={{ letterSpacing: '0.06em' }}>
            New in 1.1
          </Text>
          {FORMATS_NEW.map((format) => (
            <Badge key={format} size="lg" radius="sm" variant="light" color="teal" tt="none" fw={600}>
              {format}
            </Badge>
          ))}
        </Group>
      </Paper>

      <div>
        <Eyebrow>Made for</Eyebrow>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm" mt="xs">
          {USES.map(({ icon: UseIcon, title, text }) => (
            <Paper key={title} withBorder radius="lg" p="md">
              <ThemeIcon size={34} radius="md" variant="light" color="indigo" aria-hidden>
                <UseIcon size={20} />
              </ThemeIcon>
              <Text fw={650} mt="sm">
                {title}
              </Text>
              <Text size="sm" c="dimmed" mt={4}>
                {text}
              </Text>
            </Paper>
          ))}
        </SimpleGrid>
      </div>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
        {HIGHLIGHTS.map(({ icon: HighlightIcon, text }) => (
          <Group key={text} gap="sm" wrap="nowrap">
            <ThemeIcon size={28} radius="xl" variant="light" color="teal" aria-hidden>
              <HighlightIcon size={16} />
            </ThemeIcon>
            <Text size="sm">{text}</Text>
          </Group>
        ))}
      </SimpleGrid>
    </Stack>
  );
}

function Install() {
  const [client, setClient] = useState<Client>('Claude Code');
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
        {[
          { icon: IconPlugConnected, text: 'Any MCP client that runs local (stdio) servers' },
          { icon: IconTerminal2, text: 'Node.js 22 or later (not for the Claude Desktop extension)' },
          { icon: IconFolderCheck, text: 'An allowed folder, given with --root' },
        ].map(({ icon: NeedIcon, text }) => (
          <Paper key={text} withBorder radius="md" px="sm" py={10}>
            <Group gap={10} wrap="nowrap">
              <NeedIcon size={18} color="var(--mantine-color-indigo-6)" aria-hidden style={{ flex: 'none' }} />
              <Text size="xs" lh={1.35}>
                {text}
              </Text>
            </Group>
          </Paper>
        ))}
      </SimpleGrid>

      <SegmentedControl
        fullWidth
        radius="md"
        value={client}
        onChange={(value) => setClient(value as Client)}
        data={[...CLIENTS]}
        aria-label="MCP client"
        data-testid="mcp-clients"
      />
      <Stack gap="md" data-testid="mcp-install">
        {INSTALL[client].map((step) => (
          <Stack key={step.label} gap={8}>
            <Text size="sm">{step.intro}</Text>
            <Snippet label={step.label}>{step.code}</Snippet>
          </Stack>
        ))}
      </Stack>
      <Text size="xs" c="dimmed">
        <Code>@1</Code> keeps you on version 1 and its fixes, so an update never changes how a Setup is read without you
        choosing it. Claude Code, and VS Code or Cursor with <Code>{'${workspaceFolder}'}</Code>, allow the project folder
        automatically.
      </Text>
    </Stack>
  );
}

function UseIt() {
  return (
    <Stack gap="lg">
      <div>
        <Eyebrow>Ask in plain words</Eyebrow>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mt="xs" data-testid="mcp-prompts">
          {PROMPTS.map((prompt) => (
            <Paper key={prompt} radius="lg" px="md" py="sm" bg="gray.0" withBorder>
              <Group gap={10} wrap="nowrap" align="flex-start">
                <IconMessage2 size={18} color="var(--mantine-color-indigo-5)" aria-hidden style={{ flex: 'none', marginTop: 2 }} />
                <Text size="sm">“{prompt}”</Text>
              </Group>
            </Paper>
          ))}
        </SimpleGrid>
      </div>

      <div>
        <Eyebrow>What happens</Eyebrow>
        <Stack gap="sm" mt="xs">
          {STEPS.map((step, index) => (
            <Group key={step.title} gap="md" wrap="nowrap" align="flex-start">
              <ThemeIcon size={30} radius="xl" color="indigo" aria-hidden>
                <Text fw={700} size="sm" c="white">
                  {index + 1}
                </Text>
              </ThemeIcon>
              <div>
                <Text fw={650} size="sm">
                  {step.title}
                </Text>
                <Text size="sm" c="dimmed">
                  {step.text}
                </Text>
                <Group gap={6} mt={6}>
                  {step.tools.map((tool) => (
                    <Code key={tool} fz={11}>
                      {tool}
                    </Code>
                  ))}
                </Group>
              </div>
            </Group>
          ))}
        </Stack>
        <Text size="xs" c="dimmed" mt="sm">
          The Reference is the side you trust (the ledger, the baseline); the Comparison is the side you are checking. Text
          dates are read day first, as in this app.
        </Text>
      </div>

      <div>
        <Eyebrow>In CI</Eyebrow>
        <Text size="sm" mt={6} mb={8}>
          Commit a saved Setup and run it. Exit code 0: the same; 1: different; 2: the Setup or a file can’t be read.
        </Text>
        <Snippet label="the CI command">{CI_COMMAND}</Snippet>
      </div>
    </Stack>
  );
}

function WhereToFind() {
  return (
    <Stack gap="sm" data-testid="mcp-links">
      {LISTINGS.map(({ icon: ListingIcon, name, text, href }) => (
        <Paper
          key={name}
          component="a"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          withBorder
          radius="lg"
          p="md"
          aria-label={`${name}: ${href}`}
          style={{ textDecoration: 'none', color: 'inherit' }}
        >
          <Group gap="md" wrap="nowrap">
            <ThemeIcon size={40} radius="md" variant="light" color="indigo" aria-hidden>
              <ListingIcon size={22} />
            </ThemeIcon>
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Text fw={650} size="sm">
                {name}
              </Text>
              <Text size="xs" c="dimmed">
                {text}
              </Text>
              <Text size="xs" ff="monospace" c="indigo.7" mt={4} style={{ overflowWrap: 'anywhere' }} data-testid="mcp-url">
                {href}
              </Text>
            </Box>
            <IconExternalLink size={18} color="var(--mantine-color-gray-5)" aria-hidden style={{ flex: 'none' }} />
          </Group>
        </Paper>
      ))}
      <Group gap="xs" mt={4} wrap="nowrap" align="flex-start">
        <IconShieldCheck size={18} color="var(--mantine-color-teal-6)" aria-hidden style={{ flex: 'none', marginTop: 2 }} />
        <Text size="xs" c="dimmed">
          MIT licence, like this app. <Code>npx</Code> downloads the package from npm once; after that the server makes no
          network requests and never logs your data. The libraries bundled into it are listed in{' '}
          <Anchor href={`${REPO}/blob/main/THIRD_PARTY_LICENSES`} target="_blank" rel="noopener noreferrer" fz="xs">
            THIRD_PARTY_LICENSES
          </Anchor>
          .
        </Text>
      </Group>
    </Stack>
  );
}

/* ---------- The button and dialog ---------- */

export function PramaanMcp() {
  const [opened, { open, close }] = useDisclosure(false);
  const small = useMediaQuery('(max-width: 48em)');
  return (
    <>
      <Button variant="light" leftSection={<IconPlugConnected size={16} />} onClick={open} data-testid="mcp-button">
        Pramaan MCP
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        size={880}
        radius="lg"
        centered
        fullScreen={small}
        padding={0}
        title="Pramaan MCP"
        closeButtonProps={{ 'aria-label': 'Close' }}
        styles={{
          header: { paddingInline: 24, paddingBlock: 14, borderBottom: '1px solid var(--mantine-color-gray-2)' },
          title: { fontWeight: 700, fontSize: 17 },
        }}
      >
        <Box data-testid="mcp-dialog">
          <Box px={24} pt={20} pb={16}>
            <Group gap="md" wrap="nowrap" align="center">
              <ThemeIcon size={48} radius="md" variant="gradient" gradient={{ from: 'indigo', to: 'violet', deg: 135 }} aria-hidden visibleFrom="sm">
                <IconGitCompare size={26} />
              </ThemeIcon>
              <div>
                <Text fw={700} fz={20} lh={1.2}>
                  Exact data comparison, as a tool for AI agents
                </Text>
                <Text size="sm" c="dimmed" mt={2}>
                  A local MCP server that runs this app’s engine. Your agent asks; Pramaan compares two tables row by row on
                  a key and returns a verdict, every mismatch and an Excel or JSON export.
                </Text>
              </div>
            </Group>
            <Group gap={6} mt="md">
              <Badge variant="dot" color="teal">
                Deterministic
              </Badge>
              <Badge variant="dot" color="indigo">
                Runs locally
              </Badge>
              <Badge variant="dot" color="gray">
                No network requests
              </Badge>
              <Badge variant="dot" color="grape">
                MIT licence
              </Badge>
            </Group>
          </Box>
          <Tabs defaultValue="overview" keepMounted={false}>
            <Tabs.List px={small ? 12 : 24} grow={!small} style={{ flexWrap: 'nowrap', overflowX: 'auto', scrollbarWidth: 'none' }}>
              <Tabs.Tab value="overview">Overview</Tabs.Tab>
              <Tabs.Tab value="install">Install</Tabs.Tab>
              <Tabs.Tab value="use">Use it</Tabs.Tab>
              <Tabs.Tab value="find" style={{ whiteSpace: 'nowrap' }}>
                Where to find it
              </Tabs.Tab>
            </Tabs.List>
            <Box px={24} py={20}>
              <Tabs.Panel value="overview">
                <Overview />
              </Tabs.Panel>
              <Tabs.Panel value="install">
                <Install />
              </Tabs.Panel>
              <Tabs.Panel value="use">
                <UseIt />
              </Tabs.Panel>
              <Tabs.Panel value="find">
                <WhereToFind />
              </Tabs.Panel>
            </Box>
          </Tabs>
        </Box>
      </Modal>
    </>
  );
}
