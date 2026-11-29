import { expect, test } from '@playwright/test';

test.describe('TrailLink Release 1 MVP End-to-End Journeys', () => {
  test('Public L0 discovery, transliteration search, destination detail, voting, Bangla toggle, and offline snapshot', async ({
    page,
  }) => {
    // 1. Public visitor visits Explore without login wall
    await page.goto('/');
    await expect(page.getByTestId('explore-search-input')).toBeVisible();
    await expect(page.getByTestId('safety-disclaimer-banner')).toBeVisible();

    // 2. Transliteration search: Boklai Para -> Baklai Para
    await page.getByTestId('explore-search-input').fill('Boklai Para');
    await expect(page.getByTestId('destination-card-baklai-para')).toBeVisible();

    // 3. Navigate to flagship Destination Detail Page
    await page.getByTestId('open-destination-baklai-para').click();
    await expect(page).toHaveURL(/\/destinations\/baklai-para/);

    // Official Access Notice Banner rendered above fold + dual-source availability + discrepancy
    await expect(page.getByTestId('official-notice-banner')).toBeVisible();
    await expect(page.getByTestId('availability-discrepancy-baklai-para-homestay')).toBeVisible();
    await expect(page.getByTestId('provider-panel-baklai-para-homestay')).toBeVisible();
    await expect(page.getByTestId('visitor-panel-baklai-para-homestay')).toBeVisible();

    // 4. L0 Anonymous public voting works without login
    const voteBtn = page.getByTestId('vote-useful-80000000-0000-4000-8000-000000000001');
    await expect(voteBtn).toBeVisible();
    await voteBtn.click();
    await expect(page.getByText('Recorded')).toBeVisible();

    // 5. Switch to Bangla and verify bilingual UI & non-permission disclaimer
    await page.getByTestId('language-switcher').click();
    await expect(page.getByTestId('safety-disclaimer-banner')).toContainText(
      'মানচিত্রে প্রদর্শিত রুট বা পিন',
    );
    await page.getByTestId('language-switcher').click();

    // 6. Save Baklai Para offline pack and verify cached snapshot warning
    await page.getByTestId('detail-save-offline').click();
    await page.getByTestId('nav-offline').click();
    await expect(page).toHaveURL(/\/offline/);
    await expect(page.getByTestId('offline-pack-baklai-para')).toBeVisible();
    await page.getByTestId('open-offline-snapshot-baklai-para').click();
    await expect(page.getByTestId('cached-offline-notice-warning')).toBeVisible();
  });

  test('Instant L1 sign-up, instant post publish, Section 7.4 withhold isolation, Map, and Admin/L4 console', async ({
    page,
  }) => {
    await page.goto('/destinations/baklai-para');

    // Open Auth modal & sign up instantaneously as L1 trekker
    await page.getByTestId('sign-in-button').click();
    await page.getByPlaceholder('e.g. Arif Trekker').fill('E2E Hiker');
    await page.getByPlaceholder('you@example.com').fill(`e2e-${Date.now()}@example.com`);
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByTestId('sign-out-button')).toBeVisible();

    // Submit a sensitive report containing patrol/checkpoint details -> withheld privately
    await page.getByTestId('write-report-btn').click();
    await expect(page.getByTestId('security-prohibition-banner')).toBeVisible();
    await page
      .getByTestId('post-body-input')
      .fill('Patrol schedule shifts at 5am and checkpoint staffing is heavy.');
    await page.getByTestId('submit-post-button').click();
    await expect(page.getByTestId('withheld-review-confirmation')).toBeVisible();

    // Close modal and confirm tactical body is NOT shown publicly
    await page
      .getByTestId('withheld-review-confirmation')
      .getByRole('button', { name: 'Close' })
      .click();
    await expect(page.getByText('Patrol schedule shifts at 5am')).toHaveCount(0);

    // Check Map view & safety disclaimer
    await page.getByTestId('nav-map').click();
    await expect(page.getByTestId('map-canvas')).toBeVisible();
    await expect(page.getByTestId('map-safety-disclaimer')).toBeVisible();

    // Check Route Detail page with governing notice & safety disclaimer
    await page.goto('/routes/thanchi-baklai-tajingdong-keokradong-ruma');
    await expect(page.getByTestId('safety-disclaimer-banner')).toBeVisible();
    await expect(page.getByRole('link', { name: /Baklai Para/ })).toBeVisible();

    // Sign out and sign in as L4 Notice Verifier -> verify withheld report is in 7.4 queue
    await page.getByTestId('sign-out-button').click();
    await page.getByTestId('sign-in-button').click();
    await page.getByRole('button', { name: 'L4 Notice Verifier' }).click();
    await page.getByTestId('nav-admin').click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText('Patrol schedule shifts at 5am')).toBeVisible();
  });
});
