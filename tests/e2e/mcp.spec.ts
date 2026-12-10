/**
 * F36: the Pramaan MCP button in the header opens a dialog about Pramaan MCP, in four tabs: Overview (deterministic
 * comparison, the formats, what it is for), Install (per client), Use it (example prompts, steps, CI) and Where to find
 * it (the exact address of every live listing). The dialog is keyboard accessible: focus moves into it, Tab stays inside
 * it, Escape and the Close button close it, and focus returns to the button. EX-10 (network.spec.ts) checks that opening
 * it makes no request.
 */
import { expect, test } from './support/fixtures';
import { runSetupToResults } from './support/app';
import { setupPath } from './support/expect-results';

test('F36 Pramaan MCP opens a dialog: overview, install per client, use, and where to find it', async ({ page, folder }) => {
  void folder;
  const button = page.getByRole('banner').getByRole('button', { name: 'Pramaan MCP' });
  await expect(button).toBeVisible();
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Pramaan MCP' });
  await expect(dialog).toBeVisible();

  // Overview: deterministic comparison and the formats, prominently.
  await expect(dialog.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByTestId('mcp-deterministic')).toContainText('Deterministic, not generated');
  await expect(dialog.getByTestId('mcp-deterministic')).toContainText('never by a language model');
  const formats = dialog.getByTestId('mcp-formats');
  await expect(formats).toContainText('Compare any format with any other');
  for (const format of ['Excel (.xlsx, .xlsm, .xls)', 'CSV and delimited text', 'JSON and JSON Lines', 'XML', 'YAML', 'Parquet', 'Fixed-width text', '.xlsb', '.ods', '.numbers']) {
    await expect(formats.getByText(format, { exact: true })).toBeVisible();
  }
  for (const use of ['Reconciliation', 'Differential testing', 'Checks in CI']) await expect(dialog.getByText(use, { exact: true })).toBeVisible();
  await expect(dialog).toContainText('No network requests');
  await expect(dialog).toContainText('MIT licence');

  // Install: Claude Code first, then each client.
  await dialog.getByRole('tab', { name: 'Install' }).click();
  await expect(dialog).toContainText('Node.js 22 or later');
  const install = dialog.getByTestId('mcp-install');
  await expect(install.getByTestId('mcp-snippet').first()).toHaveText('/plugin marketplace add pskaushik91/pramaan-mcp\n/plugin install pramaan@pramaan-mcp');
  await expect(install).toContainText('claude mcp add pramaan -- npx -y pramaan-mcp@1 --root ~/Recon');
  const clients = dialog.getByTestId('mcp-clients');
  await clients.getByText('Claude Desktop', { exact: true }).click();
  await expect(install).toContainText('pramaan-mcp.mcpb');
  await expect(install).toContainText('"args": ["-y", "pramaan-mcp@1", "--root", "/Users/asha/Recon"]');
  await clients.getByText('VS Code', { exact: true }).click();
  await expect(install).toContainText('.vscode/mcp.json');
  await expect(install).toContainText('"args": ["-y", "pramaan-mcp@1", "--root", "${workspaceFolder}"]');
  await clients.getByText('Cursor', { exact: true }).click();
  await expect(install).toContainText('~/.cursor/mcp.json');
  await clients.getByText('Other clients', { exact: true }).click();
  await expect(install).toContainText('[mcp_servers.pramaan]');

  // Use it: prompts, steps and the CI command.
  await dialog.getByRole('tab', { name: 'Use it' }).click();
  await expect(dialog.getByTestId('mcp-prompts').getByText(/^“/)).toHaveCount(6);
  await expect(dialog).toContainText('npx pramaan-mcp@1 compare --setup');

  // Where to find it: every listing with its exact address, opening in a new tab.
  await dialog.getByRole('tab', { name: 'Where to find it' }).click();
  const links = dialog.getByTestId('mcp-links').getByRole('link');
  const expected = [
    ['npm', 'https://www.npmjs.com/package/pramaan-mcp'],
    ['Official MCP Registry', 'https://registry.modelcontextprotocol.io/?q=pramaan-mcp'],
    ['Glama', 'https://glama.ai/mcp/servers/pskaushik91/pramaan-mcp'],
    ['GitHub release', 'https://github.com/pskaushik91/pramaan-mcp/releases/latest'],
    ['GitHub repository', 'https://github.com/pskaushik91/pramaan-mcp'],
  ];
  await expect(dialog.getByTestId('mcp-url')).toHaveText(expected.map(([, href]) => href));
  for (const [name, href] of expected) {
    const link = links.filter({ has: page.getByText(name, { exact: true }) });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
  }
  await expect(dialog.getByTestId('mcp-links')).toContainText('io.github.pskaushik91/pramaan-mcp');
  await expect(dialog.getByTestId('mcp-links')).toContainText('provenance');
});

test('F36 the Pramaan MCP dialog is keyboard accessible: focus inside, Escape and Close, focus back on the button', async ({ page, folder }) => {
  void folder;
  const button = page.getByRole('banner').getByRole('button', { name: 'Pramaan MCP' });
  await button.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Pramaan MCP' });
  await expect(dialog).toBeVisible();
  // Focus is inside the dialog, and stays there while tabbing.
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 25; i++) await page.keyboard.press('Tab');
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  // The tabs follow the arrow keys.
  await dialog.getByRole('tab', { name: 'Overview' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('tab', { name: 'Install' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();

  await button.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
});

test('F36 the Pramaan MCP button stays in the header on the results screen', async ({ page, folder }) => {
  await folder.fill({ only: ['Comparison.xlsx', 'Reference.xlsx'] });
  await folder.choose();
  await runSetupToResults(page, setupPath('Main'));
  await page.getByRole('banner').getByRole('button', { name: 'Pramaan MCP' }).click();
  await expect(page.getByRole('dialog', { name: 'Pramaan MCP' }).getByTestId('mcp-formats')).toBeVisible();
});
