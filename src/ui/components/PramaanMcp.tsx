import { ActionIcon, Anchor, Badge, Button, Code, CopyButton, Group, List, Modal, Stack, Tabs, Text, Title, Tooltip } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconCheck, IconCopy, IconPlugConnected } from '@tabler/icons-react';
import type { ReactNode } from 'react';

/**
 * Pramaan MCP (decision F36): a button in the header that opens a dialog about Pramaan MCP, the local MCP server that
 * runs this app's engine for AI agents: what it does, how to install it in each client, how to use it, privacy, the
 * licence and links. The text and commands are taken from the pramaan-mcp README. The dialog makes no request: the
 * links open in a new tab only when clicked, and the copy buttons write to the clipboard.
 */

const REPO = 'https://github.com/pskaushik91/pramaan-mcp';

const REGISTRY = 'https://registry.modelcontextprotocol.io/v0/servers/io.github.pskaushik91%2Fpramaan-mcp/versions';

/** Where Pramaan MCP is published and listed (pramaan-mcp's docs/listings.md); listings still in review are left out. */
const LISTINGS: { label: string; href: string; text: ReactNode }[] = [
  {
    label: 'npm',
    href: 'https://www.npmjs.com/package/pramaan-mcp',
    text: (
      <>
        The package <Code>pramaan-mcp</Code>, published by GitHub Actions with npm provenance and no dependencies of its
        own. <Code>npx -y pramaan-mcp@1</Code> runs the newest 1.x version.
      </>
    ),
  },
  {
    label: 'Official MCP Registry',
    href: REGISTRY,
    text: (
      <>
        Listed as <Code>io.github.pskaushik91/pramaan-mcp</Code>, the name MCP clients and other directories look it up by.
      </>
    ),
  },
  {
    label: 'Glama',
    href: 'https://glama.ai/mcp/servers/pskaushik91/pramaan-mcp',
    text: 'Browse the tools and their quality score, and try the server in Glama’s MCP Inspector.',
  },
  {
    label: 'GitHub release',
    href: `${REPO}/releases/latest`,
    text: (
      <>
        The <Code>pramaan-mcp.mcpb</Code> extension for Claude Desktop, and the release notes.
      </>
    ),
  },
  {
    label: 'GitHub repository',
    href: REPO,
    text: 'The source, the full README, the Claude Code plugin marketplace and the issue tracker.',
  },
];

const PLUGIN = `/plugin marketplace add pskaushik91/pramaan-mcp
/plugin install pramaan@pramaan-mcp`;

const CLAUDE_CODE = 'claude mcp add pramaan -- npx -y pramaan-mcp@1 --root ~/Recon';

const MCP_SERVERS_JSON = `{
  "mcpServers": {
    "pramaan": {
      "command": "npx",
      "args": ["-y", "pramaan-mcp@1", "--root", "/Users/asha/Recon"]
    }
  }
}`;

const VS_CODE_JSON = `{
  "servers": {
    "pramaan": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "pramaan-mcp@1", "--root", "\${workspaceFolder}"]
    }
  }
}`;

const CODEX_TOML = `[mcp_servers.pramaan]
command = "npx"
args = ["-y", "pramaan-mcp@1", "--root", "/Users/asha/Recon"]`;

const CI_COMMAND = 'npx pramaan-mcp@1 compare --setup examples/orders.pramaan-mcp.json --export json --out reports/';

const PROMPTS = [
  'Compare trades_q3.xlsx with ledger.xlsx in ~/Recon and tell me which trades don’t match.',
  'Which 10 trades have the largest difference in Amount?',
  'Export the results to Excel.',
  'I changed the pricing code. Compare out/after/prices.json with out/before/prices.json, ignoring generated_at.',
  'Compare every file in out/candidate with out/baseline and tell me which ones changed.',
  'Save this setup so CI can run it.',
];

const TOOLS = ['list_files', 'describe_sheet', 'suggest_setup', 'check_setup', 'compare', 'compare_batch', 'get_results', 'export_results', 'save_setup'];

/** A command or configuration block with a copy button. */
function Snippet({ label, children }: { label: string; children: string }) {
  return (
    <div style={{ position: 'relative' }}>
      <Code block fz="xs" style={{ paddingRight: 44, whiteSpace: 'pre', overflowX: 'auto' }} data-testid="mcp-snippet">
        {children}
      </Code>
      <CopyButton value={children} timeout={1500}>
        {({ copied, copy }) => (
          <Tooltip label={copied ? 'Copied' : 'Copy'} withArrow position="left">
            <ActionIcon
              variant="subtle"
              color={copied ? 'teal' : 'gray'}
              onClick={copy}
              aria-label={`Copy ${label}`}
              style={{ position: 'absolute', top: 6, right: 6 }}
            >
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
            </ActionIcon>
          </Tooltip>
        )}
      </CopyButton>
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <Title order={3} fz="md" mt="xs">
      {children}
    </Title>
  );
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Anchor href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </Anchor>
  );
}

function InstallTabs() {
  return (
    <Tabs defaultValue="claude-code" keepMounted={false}>
      <Tabs.List>
        <Tabs.Tab value="claude-code">Claude Code</Tabs.Tab>
        <Tabs.Tab value="claude-desktop">Claude Desktop</Tabs.Tab>
        <Tabs.Tab value="cursor">Cursor</Tabs.Tab>
        <Tabs.Tab value="vs-code">VS Code</Tabs.Tab>
        <Tabs.Tab value="other">Other clients</Tabs.Tab>
      </Tabs.List>

      <Tabs.Panel value="claude-code" pt="sm">
        <Stack gap="xs">
          <Text size="sm">
            <b>Plugin (recommended).</b> The repository is also a plugin marketplace. The plugin adds the server, the
            compare-tables skill and two prompts, and allows the project folder automatically.
          </Text>
          <Snippet label="the plugin commands">{PLUGIN}</Snippet>
          <Text size="sm">
            <b>Server only.</b> Add <Code>--scope project</Code> to share it with a team through the project’s{' '}
            <Code>.mcp.json</Code>.
          </Text>
          <Snippet label="the Claude Code command">{CLAUDE_CODE}</Snippet>
        </Stack>
      </Tabs.Panel>

      <Tabs.Panel value="claude-desktop" pt="sm">
        <Stack gap="xs">
          <Text size="sm">
            <b>Extension.</b> Download <Code>pramaan-mcp.mcpb</Code> from the{' '}
            <Link href={`${REPO}/releases/latest`}>latest release</Link>, open it, and choose your allowed folders when
            asked. It brings its own Node.js.
          </Text>
          <Text size="sm">
            <b>Or by hand.</b> Add this to <Code>claude_desktop_config.json</Code> (Settings → Developer → Edit Config):
          </Text>
          <Snippet label="the Claude Desktop configuration">{MCP_SERVERS_JSON}</Snippet>
        </Stack>
      </Tabs.Panel>

      <Tabs.Panel value="cursor" pt="sm">
        <Stack gap="xs">
          <Text size="sm">
            Add this to <Code>~/.cursor/mcp.json</Code>, or to <Code>.cursor/mcp.json</Code> in a project. In a project,{' '}
            <Code>{'${workspaceFolder}'}</Code> can take the place of the folder.
          </Text>
          <Snippet label="the Cursor configuration">{MCP_SERVERS_JSON}</Snippet>
        </Stack>
      </Tabs.Panel>

      <Tabs.Panel value="vs-code" pt="sm">
        <Stack gap="xs">
          <Text size="sm">
            Add this to <Code>.vscode/mcp.json</Code> in your project. The project folder becomes the allowed folder.
          </Text>
          <Snippet label="the VS Code configuration">{VS_CODE_JSON}</Snippet>
        </Stack>
      </Tabs.Panel>

      <Tabs.Panel value="other" pt="sm">
        <Stack gap="xs">
          <Text size="sm">
            <b>Windsurf</b> (<Code>~/.codeium/windsurf/mcp_config.json</Code>) and <b>Gemini CLI</b> (
            <Code>~/.gemini/settings.json</Code>) take the same <Code>mcpServers</Code> JSON as Claude Desktop and Cursor.{' '}
            <b>Codex CLI</b> (<Code>~/.codex/config.toml</Code>):
          </Text>
          <Snippet label="the Codex CLI configuration">{CODEX_TOML}</Snippet>
          <Text size="sm">
            Any other client that runs local (stdio) servers works the same way. To see that the server starts:
          </Text>
          <Snippet label="the check command">npx -y pramaan-mcp@1 --help</Snippet>
        </Stack>
      </Tabs.Panel>
    </Tabs>
  );
}

export function PramaanMcp() {
  const [opened, { open, close }] = useDisclosure(false);
  return (
    <>
      <Button variant="light" leftSection={<IconPlugConnected size={16} />} onClick={open} data-testid="mcp-button">
        Pramaan MCP
      </Button>
      <Modal opened={opened} onClose={close} title="Pramaan MCP" size={820} centered closeButtonProps={{ 'aria-label': 'Close' }}>
        <Stack gap="sm" data-testid="mcp-dialog">
          <Text size="sm">
            Pramaan MCP is a local Model Context Protocol server that lets AI agents use this app’s comparison. The agent
            compares a Reference table with a Comparison table, row by row on a key, with the same rules as this app for
            numbers, dates, blanks, duplicate keys and error values. It gets a verdict, the mismatches, and an Excel or
            JSON export of every difference. Use it to reconcile files, and to check a program’s output against a trusted
            baseline (differential testing).
          </Text>
          <Group gap={6}>
            <Badge variant="light">Runs on your computer</Badge>
            <Badge variant="light">No network requests</Badge>
            <Badge variant="light">MIT licence</Badge>
            <Badge variant="light" color="gray">
              npm: pramaan-mcp
            </Badge>
          </Group>
          <Text size="sm" c="dimmed">
            It reads Excel, CSV and JSON files, and from version 1.1 also XML, YAML, Parquet, fixed-width text, .ods, .xlsb
            and .numbers. Any pairing of formats can be compared.
          </Text>

          <Heading>What you need</Heading>
          <List size="sm" spacing={4}>
            <List.Item>
              An MCP client: Claude Code, Claude Desktop, Cowork, Cursor, VS Code, Windsurf, Codex CLI, Gemini CLI or any
              client that runs local (stdio) servers.
            </List.Item>
            <List.Item>Node.js 22 or later, except in Claude Desktop with the .mcpb extension, which brings its own.</List.Item>
            <List.Item>
              At least one allowed folder: the folders Pramaan MCP may read and write, given with <Code>--root</Code>. It
              reads nothing until one is set. Claude Code, and VS Code or Cursor with <Code>{'${workspaceFolder}'}</Code>,
              allow the project folder automatically.
            </List.Item>
          </List>

          <Heading>Install</Heading>
          <InstallTabs />
          <Text size="xs" c="dimmed">
            <Code>@1</Code> keeps you on version 1 and its fixes, so an update never changes how a Setup is read without you
            choosing it.
          </Text>

          <Heading>Use it</Heading>
          <Text size="sm">Ask in plain words; the agent picks the tools. For example:</Text>
          <List size="sm" spacing={4} data-testid="mcp-prompts">
            {PROMPTS.map((prompt) => (
              <List.Item key={prompt}>“{prompt}”</List.Item>
            ))}
          </List>
          <Text size="sm">
            The agent confirms the key with you when Pramaan is not sure of it. The Reference is the side you trust (the
            ledger, the baseline, the expected results); the Comparison is the side you are checking. Text dates are read
            day first, as in this app.
          </Text>
          <Text size="sm">
            The tools: {TOOLS.map((tool, index) => (
              <span key={tool}>
                <Code>{tool}</Code>
                {index < TOOLS.length - 1 ? ', ' : '.'}
              </span>
            ))}{' '}
            The{' '}
            <Link href={`${REPO}/tree/main/examples`}>examples</Link> folder has a Reference and a Comparison with four
            known differences, to try it in a minute.
          </Text>
          <Text size="sm">
            <b>In CI.</b> Save a Setup with the agent, commit it, and run the command below. It exits with 0 when the files
            are the same, 1 when they differ and 2 when the Setup or a file cannot be read.
          </Text>
          <Snippet label="the CI command">{CI_COMMAND}</Snippet>

          <Heading>Privacy</Heading>
          <Text size="sm">
            Pramaan MCP runs on your computer. <Code>npx</Code> downloads the package from npm when it first starts (the
            .mcpb extension needs no download); after that the server makes no network requests. It reads only the
            folders you allow, writes only the exports and setup files you ask for, never changes your source files and
            never logs your data.
          </Text>

          <Heading>Licence</Heading>
          <Text size="sm">
            MIT, like this app. The libraries bundled into the package are listed, with their licences, in{' '}
            <Link href={`${REPO}/blob/main/THIRD_PARTY_LICENSES`}>THIRD_PARTY_LICENSES</Link>.
          </Text>

          <Heading>Where to find it</Heading>
          <List size="sm" spacing={6} data-testid="mcp-links">
            {LISTINGS.map((listing) => (
              <List.Item key={listing.label}>
                <Link href={listing.href}>{listing.label}</Link>: {listing.text}
              </List.Item>
            ))}
          </List>
          <Text size="xs" c="dimmed">
            The README on GitHub has every setting, the folders each client allows and troubleshooting.
          </Text>
        </Stack>
      </Modal>
    </>
  );
}
