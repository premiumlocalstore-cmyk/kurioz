import type { CoreCategory } from './curatedArticles';

export type ContentKind = 'berita' | 'explainer';
export type CardVariant = 'standard' | 'carousel' | 'text-only' | 'poll-focus' | 'timeline';
export type CurationLabel = 'Diringkas AI' | 'Dikurasi redaksi';

export interface ArticleQuiz {
  question: string;
  options: [string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface TimelineStep {
  dateLabel: string;
  title: string;
  detail: string;
}

export interface ArticleEnhancement {
  contentKind: ContentKind;
  cardVariant: CardVariant;
  curationLabel: CurationLabel;
  whyImportant: string;
  quiz?: ArticleQuiz;
  timelineSteps?: TimelineStep[];
  starterQuestions: [string, string];
}

export interface DailyStorySlide {
  id: string;
  articleId: string;
  category: CoreCategory;
  kicker: string;
  headline: string;
  summary: string;
  imageUrl: string;
  imageAlt: string;
  sourceName: string;
  durationSec: number;
}

export interface ThematicCollection {
  id: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  estimatedMinutes: number;
  coverImageUrl: string;
  coverImageAlt: string;
  articleIds: string[];
}

/**
 * Stories dan Koleksi Tematik dibangun dinamis dari artikel RSS aktif di feed,
 * bukan data dummy statis.
 */
export const DAILY_STORIES: DailyStorySlide[] = [];
export const THEMATIC_COLLECTIONS: ThematicCollection[] = [];

export const ARTICLE_ENHANCEMENTS: Record<string, ArticleEnhancement> = {};

export function getArticleEnhancement(articleId: string): ArticleEnhancement {
  return (
    ARTICLE_ENHANCEMENTS[articleId] ?? {
      contentKind: 'berita',
      cardVariant: 'carousel',
      curationLabel: 'Diringkas AI',
      whyImportant: 'Ringkasan cepat dari sumber asli agar kamu langsung paham inti beritanya.',
      starterQuestions: [
        'Apa inti paling penting dari berita ini?',
        'Apa dampaknya untuk kehidupan sehari-hari?',
      ],
    }
  );
}
