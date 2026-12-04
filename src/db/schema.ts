import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  photoUrl: text('photo_url'),
  preferredCategories: jsonb('preferred_categories').$type<string[]>().notNull().default([]),
  breakingAlertsEnabled: boolean('breaking_alerts_enabled').notNull().default(true),
  currentStreak: integer('current_streak').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastReadDate: text('last_read_date'),
  articlesReadCount: integer('articles_read_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  deck: text('deck').notNull(),
  body: text('body').notNull(),
  aiSummary: text('ai_summary').notNull(),
  aiTakeaways: jsonb('ai_takeaways').$type<string[]>().notNull().default([]),
  aiWhyItMatters: text('ai_why_it_matters').notNull(),
  readingLevel: text('reading_level').notNull().default('Grade 7 · Plain English'),
  category: text('category').notNull(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull().default('Staff Reporter'),
  imageUrl: text('image_url'),
  imageCaption: text('image_caption'),
  readMinutes: integer('read_minutes').notNull().default(3),
  isBreaking: boolean('is_breaking').notNull().default(false),
  isFeatured: boolean('is_featured').notNull().default(false),
  votesCount: integer('votes_count').notNull().default(0),
  commentsCount: integer('comments_count').notNull().default(0),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
});

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id')
    .references(() => articles.id, { onDelete: 'cascade' })
    .notNull(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  authorPhoto: text('author_photo'),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const articleVotes = pgTable(
  'article_votes',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('article_votes_article_user_idx').on(table.articleId, table.userUid)]
);

export const bookmarks = pgTable(
  'bookmarks',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('bookmarks_article_user_idx').on(table.articleId, table.userUid)]
);

export const articleReads = pgTable(
  'article_reads',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    readDate: text('read_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('article_reads_article_user_idx').on(table.articleId, table.userUid)]
);

export const userBadges = pgTable(
  'user_badges',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    badgeKey: text('badge_key').notNull(),
    earnedAt: timestamp('earned_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_badges_user_key_idx').on(table.userUid, table.badgeKey)]
);

export const breakingAlerts = pgTable('breaking_alerts', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id').references(() => articles.id, { onDelete: 'set null' }),
  headline: text('headline').notNull(),
  summary: text('summary').notNull(),
  category: text('category').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  comments: many(comments),
  votes: many(articleVotes),
  bookmarks: many(bookmarks),
  reads: many(articleReads),
  badges: many(userBadges),
}));

export const articlesRelations = relations(articles, ({ many }) => ({
  comments: many(comments),
  votes: many(articleVotes),
  bookmarks: many(bookmarks),
  reads: many(articleReads),
  alerts: many(breakingAlerts),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  article: one(articles, {
    fields: [comments.articleId],
    references: [articles.id],
  }),
  author: one(users, {
    fields: [comments.userUid],
    references: [users.uid],
  }),
}));

export const articleVotesRelations = relations(articleVotes, ({ one }) => ({
  article: one(articles, {
    fields: [articleVotes.articleId],
    references: [articles.id],
  }),
  user: one(users, {
    fields: [articleVotes.userUid],
    references: [users.uid],
  }),
}));

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  article: one(articles, {
    fields: [bookmarks.articleId],
    references: [articles.id],
  }),
  user: one(users, {
    fields: [bookmarks.userUid],
    references: [users.uid],
  }),
}));

export const articleReadsRelations = relations(articleReads, ({ one }) => ({
  article: one(articles, {
    fields: [articleReads.articleId],
    references: [articles.id],
  }),
  user: one(users, {
    fields: [articleReads.userUid],
    references: [users.uid],
  }),
}));

export const userBadgesRelations = relations(userBadges, ({ one }) => ({
  user: one(users, {
    fields: [userBadges.userUid],
    references: [users.uid],
  }),
}));

export const breakingAlertsRelations = relations(breakingAlerts, ({ one }) => ({
  article: one(articles, {
    fields: [breakingAlerts.articleId],
    references: [articles.id],
  }),
}));

// ================= ADMIN CMS & AUTO SOURCING PERSISTENCE TABLES =================

export const pahamAdminUsers = pgTable('paham_admin_users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pahamAdminArticles = pgTable('paham_admin_articles', {
  id: text('id').primaryKey(),
  normalizedUrl: text('normalized_url').notNull(),
  status: text('status').notNull(),
  data: jsonb('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pahamMediaSources = pgTable('paham_media_sources', {
  domain: text('domain').primaryKey(),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pahamAuditLogs = pgTable('paham_audit_logs', {
  id: text('id').primaryKey(),
  data: jsonb('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pahamArticleStats = pgTable('paham_article_stats', {
  articleId: text('article_id').primaryKey(),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pahamAdminSettings = pgTable('paham_admin_settings', {
  key: text('key').primaryKey(),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

