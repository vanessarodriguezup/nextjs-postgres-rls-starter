import { expect, test } from '@playwright/test';

test('owner signs in, creates a project and sees it listed', async ({ page }) => {
  const name = `Smoke test ${Date.now()}`;

  await page.goto('/login');
  await page.getByLabel('Email').fill('jane.doe@acme.example.com');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'Acme Corp' })).toBeVisible();
  await expect(page.getByTestId('role')).toHaveText('owner');

  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Description').fill('Created by Playwright');
  await page.getByRole('button', { name: 'Create project' }).click();

  await expect(page.getByTestId('projects-table').getByText(name)).toBeVisible();
  await expect(page.getByText('project.created').first()).toBeVisible();
});

test('a viewer sees projects but no create form', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('sam.viewer@acme.example.com');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByTestId('role')).toHaveText('viewer');
  await expect(page.getByTestId('projects-table')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create project' })).toHaveCount(0);
});
