import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RadarCardItem, shouldDisplayVendorBadge } from '../src/components/RadarCardItem';
import type { RadarCard } from '../src/types/radar';

function makeBaseCard(overrides: Partial<RadarCard> = {}): RadarCard {
  return {
    id: 'deal:must_grab:123',
    title: '「网易云音乐」12 月领免费会员，随机 7 天 左右，共 128 天',
    badges: [
      { text: 'media', tone: 'accent' },
      { text: '白嫖/免费', tone: 'blue' },
    ],
    filterKeys: { category: 'media' },
    searchText: 'netease',
    url: 'https://example.com/netease',
    score: 7.4,
    ...overrides,
  };
}

describe('RadarCardItem — duplicate vendor suppression & long badge truncation', () => {
  it('suppresses vendor badge when vendor duplicates the card title verbatim or up to whitespace/case', () => {
    const title = '「网易云音乐」12 月领免费会员，随机 7 天 左右，共 128 天';
    expect(shouldDisplayVendorBadge(title, title)).toBe(false);
    expect(
      shouldDisplayVendorBadge('「网易云音乐」 12月领免费会员，随机7天左右，共128天', title)
    ).toBe(false);
    expect(shouldDisplayVendorBadge('  OpenAI  ', 'openai')).toBe(false);
    expect(shouldDisplayVendorBadge('网易云音乐', title)).toBe(true);
    expect(shouldDisplayVendorBadge('   ', title)).toBe(false);
  });

  it('omits redundant vendor pill on collapsible deal cards when vendor equals title', () => {
    const title = '「网易云音乐」12 月领免费会员，随机 7 天 左右，共 128 天';
    const html = renderToStaticMarkup(
      React.createElement(RadarCardItem, {
        lang: 'zh',
        card: makeBaseCard({ vendor: title }),
      })
    );

    expect(html).toContain('min-w-0 overflow-hidden');
    // Title renders once inside the headline button, NOT duplicated as a vendor badge span
    expect(html.match(/网易云音乐/g)).toHaveLength(1);
    expect(html).toContain('白嫖/免费');
  });

  it('truncates long distinct vendor and badge labels cleanly inside collapsible & standard cards', () => {
    const longVendor = 'UltraLongUpstreamProviderNameThatMustTruncateInsideNarrowSidePanelCards';
    const longBadge = 'VeryLongCategoryOrRiskWarningTagLabelThatCannotOverflowCardBounds';

    const dealHtml = renderToStaticMarkup(
      React.createElement(RadarCardItem, {
        lang: 'zh',
        card: makeBaseCard({
          id: 'deal:must_grab:456',
          vendor: longVendor,
          badges: [{ text: longBadge, tone: 'warn' }],
        }),
      })
    );
    expect(dealHtml).toContain(`title="${longVendor}"`);
    expect(dealHtml).toContain(`<span class="min-w-0 truncate">${longVendor}</span>`);
    expect(dealHtml).toContain(`title="${longBadge}"`);
    expect(dealHtml).toContain(`<span class="min-w-0 truncate">${longBadge}</span>`);

    const stdHtml = renderToStaticMarkup(
      React.createElement(RadarCardItem, {
        lang: 'en',
        card: makeBaseCard({
          id: 'raw:item:789',
          title: 'Standard Feed Title',
          vendor: longVendor,
          badges: [{ text: longBadge, tone: 'blue' }],
        }),
      })
    );
    expect(stdHtml).toContain('min-w-0 overflow-hidden');
    expect(stdHtml).toContain(`<span class="min-w-0 truncate">${longVendor}</span>`);
    expect(stdHtml).toContain(`<span class="min-w-0 truncate">${longBadge}</span>`);
  });
});
