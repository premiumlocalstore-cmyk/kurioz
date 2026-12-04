import { Fragment } from 'react';
import {
  INFO_FOOTER_LINKS,
  SHARE_FOOTER_LINK_IDS,
  formatCopyrightLine,
  type InfoPageId,
} from '../../lib/infoPages';

interface KuriozInfoFooterProps {
  variant: 'desktop' | 'mobile-profile' | 'share-inline';
  companyLegalName?: string | null;
  activePageId?: InfoPageId | null;
  onNavigate: (path: string) => void;
  className?: string;
}

const LINK_BASE_CLASSES =
  'text-[12px] leading-[1.5] text-[#6B6679] dark:text-[#9F98B5] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B4BF5] rounded-[3px] transition-colors cursor-pointer';

export function KuriozInfoFooter({
  variant,
  companyLegalName,
  activePageId = null,
  onNavigate,
  className = '',
}: KuriozInfoFooterProps) {
  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate(path);
  };

  const copyrightLine = formatCopyrightLine(companyLegalName);

  if (variant === 'share-inline') {
    const shareLinks = SHARE_FOOTER_LINK_IDS.map((id) =>
      INFO_FOOTER_LINKS.find((item) => item.id === id)
    ).filter((item): item is (typeof INFO_FOOTER_LINKS)[number] => Boolean(item));

    return (
      <footer
        aria-label="Informasi Kurioz"
        className={`flex items-center justify-center flex-wrap gap-x-1.5 text-[12px] text-[#6B6679] dark:text-[#9F98B5] ${className}`}
      >
        {shareLinks.map((item, idx) => (
          <Fragment key={item.id}>
            {idx > 0 && (
              <span aria-hidden="true" className="select-none opacity-75">
                ·
              </span>
            )}
            <a
              href={item.path}
              onClick={(e) => handleLinkClick(e, item.path)}
              className={LINK_BASE_CLASSES}
            >
              {item.label}
            </a>
          </Fragment>
        ))}
      </footer>
    );
  }

  if (variant === 'mobile-profile') {
    return (
      <footer
        aria-label="Informasi Kurioz"
        className={`pt-2 px-1 space-y-3 ${className}`}
      >
        <nav
          aria-label="Tautan informasi Kurioz"
          className="grid grid-cols-2 gap-x-3 gap-y-2"
        >
          {INFO_FOOTER_LINKS.map((item) => {
            const isCurrent = activePageId === item.id;
            return (
              <a
                key={item.id}
                href={item.path}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, item.path)}
                className={`${LINK_BASE_CLASSES} inline-flex items-center min-h-[24px] ${
                  isCurrent ? 'font-semibold text-[#4F2FD6] dark:text-[#C5B3FF]' : ''
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <p className="text-[12px] leading-[1.45] text-[#6B6679] dark:text-[#9F98B5]">
          {copyrightLine}
        </p>
      </footer>
    );
  }

  // Desktop (>= 1024px) right column footer: links separated by 12px gap (no middle dots)
  return (
    <footer aria-label="Informasi Kurioz" className={`space-y-2.5 ${className}`}>
      <nav
        aria-label="Tautan informasi Kurioz"
        className="flex flex-wrap items-center gap-x-[12px] gap-y-1.5"
      >
        {INFO_FOOTER_LINKS.map((item) => {
          const isCurrent = activePageId === item.id;
          return (
            <a
              key={item.id}
              href={item.path}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={(e) => handleLinkClick(e, item.path)}
              className={`${LINK_BASE_CLASSES} ${
                isCurrent ? 'font-semibold text-[#4F2FD6] dark:text-[#C5B3FF]' : ''
              }`}
            >
              {item.label}
            </a>
          );
        })}
      </nav>

      <p className="text-[12px] leading-[1.45] text-[#6B6679] dark:text-[#9F98B5]">
        {copyrightLine}
      </p>
    </footer>
  );
}
