import React from 'react';

export const BRAND_CONFIG = {
  name: 'Kurioz',
  wordmark: 'kurioz',
  mascotName: 'Valo',
  domain: 'kurioz.id',
  emailExample: 'redaksi@kurioz.id',
  tagline: 'Opini ringan sehari-hari',
  colors: {
    plum: '#231535',
    lavender: '#C8B6FF',
    canvasLight: '#E6E9FB',
    canvasDark: '#120D1B',
    amber: '#FFBC2B',
    kabut: '#F8F6FB',
    putih: '#FFFFFF',
  },
  assets: {
    logoPrimary: '/assets/kurioz-logo-primary.svg',
    logoReverse: '/assets/kurioz-logo-reverse.svg',
    appIcon: '/icon.svg',
    valo3d: '/assets/mascot/mascot-greet.png',
    valoAvatar: '/assets/mascot/mascot-greet.png',
    valoAvatarDark: '/assets/mascot/mascot-greet.png',
  },
} as const;

export interface BrandLogoProps {
  /**
   * - `auto`: Plum `kurioz` + Amber light rays on light mode; White `kurioz` + Amber rays on dark mode.
   * - `primary`: Always Plum #231535 + Amber #FFBC2B (for light/lavender surfaces).
   * - `reverse`: Always White #FFFFFF + Amber #FFBC2B (for Plum/dark surfaces).
   * - `mark`: Standalone Plum app-icon symbol (`k` with two amber rays).
   * - `app-icon`: Rounded square Kurioz app icon.
   */
  variant?: 'auto' | 'primary' | 'reverse' | 'mark' | 'app-icon';
  height?: number;
  className?: string;
  alt?: string;
}

/**
 * Official Kurioz Brand Logo following Kurioz Panduan Merek v1.0.
 * Lowercase geometric `kurioz` wordmark with two Amber (#FFBC2B) light rays above `k`.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'auto',
  height = 28,
  className = '',
  alt = BRAND_CONFIG.name,
}) => {
  if (variant === 'app-icon' || variant === 'mark') {
    return (
      <img
        src={BRAND_CONFIG.assets.appIcon}
        alt={alt}
        width={height}
        height={height}
        draggable={false}
        style={{ width: height, height }}
        className={`block shrink-0 rounded-[22%] object-cover select-none ${className}`}
      />
    );
  }

  const width = Math.round(height * (420 / 116));

  if (variant === 'primary') {
    return (
      <img
        src={BRAND_CONFIG.assets.logoPrimary}
        alt={alt}
        width={width}
        height={height}
        draggable={false}
        style={{ height, width: 'auto' }}
        className={`block shrink-0 object-contain select-none ${className}`}
      />
    );
  }

  if (variant === 'reverse') {
    return (
      <img
        src={BRAND_CONFIG.assets.logoReverse}
        alt={alt}
        width={width}
        height={height}
        draggable={false}
        style={{ height, width: 'auto' }}
        className={`block shrink-0 object-contain select-none ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center shrink-0 select-none ${className}`}
      style={{ height }}
    >
      <img
        src={BRAND_CONFIG.assets.logoPrimary}
        alt={alt}
        width={width}
        height={height}
        draggable={false}
        style={{ height, width: 'auto' }}
        className="block dark:hidden object-contain"
      />
      <img
        src={BRAND_CONFIG.assets.logoReverse}
        alt={alt}
        width={width}
        height={height}
        draggable={false}
        style={{ height, width: 'auto' }}
        className="hidden dark:block object-contain"
      />
    </span>
  );
};
