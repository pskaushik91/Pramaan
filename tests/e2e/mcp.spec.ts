/**
 * F36: the Pramaan MCP button in the header opens a dialog about Pramaan MCP: what it does, how to install it in each
 * client, example prompts, privacy, the licence and where it is listed. The dialog is keyboard accessible: focus moves into it, Tab
 * stays inside it, Escape and the Close button close it, and focus returns to the button. EX-10 (network.spec.ts) checks
 * that opening it makes no request.
 */
import { expect, test } from './support/fixtures';
import { runSetupToResults } from './support/app';
import { setupPath } from './support/expect-results';

test('F36 Pramaan MCP opens a dialog with the install commands, example prompts, privacy, licence and where to find it', async ({ page, folder }) => {
  void folder;
  const button = page.getByRole('banner').getByRole('button', { name: 'Pramaan MCP' });
  await expect(button).toBeVisible();
  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Pramaan MCP' });
  await expect(dialog).toBeVisible();

  await expect(dialog).toContainText('No network requests');
  await expect(dialog).toContainText('MIT');
  await expect(dialog).toContainText('Node.js 22 or later');
  // Claude Code is the tab shown first: the plugin and the server-only command.
  await expect(dialog.getByTestId('mcp-snippet').first()).toHaveText('/plugin marketplace add pskaushik91/pramaan-mcp\n/plugin install pramaan@pramaan-mcp');
  await expect(dialog).toContainText('claude mcp add pramaan -- npx -y pramaan-mcp@1 --root ~/Recon');
  // Each client has its own tab.
  await dialog.getByRole('tab', { name: 'Claude Desktop' }).click();
  await expect(dialog).toContainText('pramaan-mcp.mcpb');
  await expect(dialog).toContainText('"args": ["-y", "pramaan-mcp@1", "--root", "/Users/asha/Recon"]');
  await dialog.getByRole('tab', { name: 'VS Code' }).click();
  await expect(dialog).toContainText('.vscode/mcp.json');
  await expect(dialog).toContainText('"args": ["-y", "pramaan-mcp@1", "--root", "${workspaceFolder}"]');
  await dialog.getByRole('tab', { name: 'Cursor' }).click();
  await expect(dialog).toContainText('~/.cursor/mcp.json');
  await dialog.getByRole('tab', { name: 'Other clients' }).click();
  await expect(dialog).toContainText('[mcp_servers.pramaan]');

  await expect(dialog.getByTestId('mcp-prompts').getByRole('listitem')).toHaveCount(6);
  const links = dialog.getByTestId('mcp-links').getByRole('link');
  await expect(links).toHaveCount(5);
  await expect(dialog.getByTestId('mcp-links')).toContainText('io.github.pskaushik91/pramaan-mcp');
  await expect(dialog.getByTestId('mcp-links')).toContainText('provenance');
  for (const [name, href] of [
    ['npm', 'https://www.npmjs.com/package/pramaan-mcp'],
    ['Official MCP Registry', 'https://registry.modelcontextprotocol.io/v0/servers/io.github.pskaushik91%2Fpramaan-mcp/versions'],
    ['Glama', 'https://glama.ai/mcp/servers/pskaushik91/pramaan-mcp'],
    ['GitHub release', 'https://github.com/pskaushik91/pramaan-mcp/releases/latest'],
    ['GitHub repository', 'https://github.com/pskaushik91/pramaan-mcp'],
  ]) {
    const link = links.getByText(name, { exact: true });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
  }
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
  await expect(page.getByRole('dialog', { name: 'Pramaan MCP' })).toContainText('Install');
});
