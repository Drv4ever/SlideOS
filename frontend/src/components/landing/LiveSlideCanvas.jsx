import { useMemo } from 'react';
import { computeSlideLayout } from '../../utils/designedLayouts';
import SlideStage from '../SlideStage';

/**
 * Renders a real SlideOS slide using the production computeSlideLayout -> SlideStage
 * pipeline inside an aspect-video inline-size container so cqw typography scales 1:1.
 */
export function LiveSlideCanvas({
  slide,
  designTheme,
  index = 0,
  total = 1,
  className = '',
  brand = 'SlideOS',
}) {
  const desc = useMemo(
    () =>
      computeSlideLayout(slide, designTheme, {
        index,
        total,
        brand,
      }),
    [slide, designTheme, index, total, brand]
  );

  return (
    <div
      className={`relative w-full aspect-video overflow-hidden select-none ${className}`}
      style={{ containerType: 'inline-size' }}
    >
      <SlideStage
        desc={desc}
        animating={false}
        accentFont={designTheme.headingFont}
        bodyFont={designTheme.bodyFont}
      />
    </div>
  );
}
