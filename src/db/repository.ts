import { and, desc, eq, gte, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  articleReads,
  articles,
  articleVotes,
  bookmarks,
  breakingAlerts,
  comments,
  userBadges,
  users,
} from './schema.ts';
import type {
  ArticleItem,
  BreakingAlertItem,
  CommentItem,
  UserProfile,
} from '../types/news.ts';

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getYesterdayKey(todayKey: string): string {
  const dt = new Date(`${todayKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return toDateKey(dt);
}

export async function upsertUser(input: {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string | null;
}) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email,
        displayName: input.displayName,
        photoUrl: input.photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email,
          displayName: input.displayName,
          photoUrl: input.photoUrl ?? null,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Failed to upsert user:', error);
    throw new Error('Unable to sync your reader profile right now.', { cause: error });
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!user) return null;

    const [earnedBadges, commentsAgg, votesAgg, bookmarksAgg] = await Promise.all([
      db
        .select({ badgeKey: userBadges.badgeKey, earnedAt: userBadges.earnedAt })
        .from(userBadges)
        .where(eq(userBadges.userUid, uid))
        .orderBy(desc(userBadges.earnedAt)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(comments)
        .where(eq(comments.userUid, uid)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(articleVotes)
        .where(eq(articleVotes.userUid, uid)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(bookmarks)
        .where(eq(bookmarks.userUid, uid)),
    ]);

    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      preferredCategories: user.preferredCategories ?? [],
      breakingAlertsEnabled: user.breakingAlertsEnabled,
      currentStreak: user.currentStreak,
      longestStreak: user.longestStreak,
      lastReadDate: user.lastReadDate,
      articlesReadCount: user.articlesReadCount,
      commentsCount: commentsAgg[0]?.count ?? 0,
      votesCount: votesAgg[0]?.count ?? 0,
      bookmarksCount: bookmarksAgg[0]?.count ?? 0,
      badges: earnedBadges.map((b) => ({
        badgeKey: b.badgeKey,
        earnedAt: b.earnedAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Failed to load user profile:', error);
    throw new Error('Unable to load your profile data.', { cause: error });
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { preferredCategories?: string[]; breakingAlertsEnabled?: boolean }
) {
  try {
    const payload: Partial<typeof users.$inferInsert> = {};
    if (updates.preferredCategories !== undefined) {
      payload.preferredCategories = updates.preferredCategories;
    }
    if (updates.breakingAlertsEnabled !== undefined) {
      payload.breakingAlertsEnabled = updates.breakingAlertsEnabled;
    }
    const [updated] = await db
      .update(users)
      .set(payload)
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  } catch (error) {
    console.error('Failed to update user preferences:', error);
    throw new Error('Could not save your preferences.', { cause: error });
  }
}

async function grantBadgeIfEarned(uid: string, badgeKey: string): Promise<boolean> {
  const inserted = await db
    .insert(userBadges)
    .values({ userUid: uid, badgeKey })
    .onConflictDoNothing()
    .returning();
  return inserted.length > 0;
}

export async function evaluateAndGrantBadges(
  uid: string,
  options?: { readBreaking?: boolean }
): Promise<string[]> {
  const profile = await getUserProfile(uid);
  if (!profile) return [];

  const newlyEarned: string[] = [];
  const checks: Array<[boolean, string]> = [
    [profile.articlesReadCount >= 1, 'first_read'],
    [profile.articlesReadCount >= 5, 'curious_mind'],
    [profile.currentStreak >= 3, 'streak_3'],
    [profile.currentStreak >= 7, 'streak_7'],
    [profile.commentsCount >= 1, 'civic_voice'],
    [profile.bookmarksCount >= 3, 'fact_curator'],
    [profile.votesCount >= 3, 'signal_booster'],
    [Boolean(options?.readBreaking), 'breaking_responder'],
  ];

  for (const [condition, key] of checks) {
    if (condition) {
      const granted = await grantBadgeIfEarned(uid, key);
      if (granted) newlyEarned.push(key);
    }
  }
  return newlyEarned;
}

export async function listArticles(params: {
  search?: string;
  category?: string;
  categories?: string[];
  breakingOnly?: boolean;
  dateRange?: 'all' | 'today' | 'week';
  sort?: 'latest' | 'votes' | 'discussed' | 'quickest';
  bookmarkedOnly?: boolean;
  userUid?: string;
}): Promise<ArticleItem[]> {
  try {
    const conditions = [];

    if (params.search && params.search.trim().length > 0) {
      const pattern = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(articles.title, pattern),
          ilike(articles.deck, pattern),
          ilike(articles.aiSummary, pattern),
          ilike(articles.body, pattern),
          ilike(articles.category, pattern)
        )
      );
    }

    if (params.category && params.category !== 'All') {
      conditions.push(eq(articles.category, params.category));
    } else if (params.categories && params.categories.length > 0) {
      conditions.push(inArray(articles.category, params.categories));
    }

    if (params.breakingOnly) {
      conditions.push(eq(articles.isBreaking, true));
    }

    if (params.dateRange === 'today') {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      conditions.push(gte(articles.publishedAt, since));
    } else if (params.dateRange === 'week') {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      conditions.push(gte(articles.publishedAt, since));
    }

    let userVoteIds = new Set<number>();
    let userBookmarkIds = new Set<number>();
    let userReadIds = new Set<number>();

    if (params.userUid) {
      const [votesRows, bookmarkRows, readRows] = await Promise.all([
        db
          .select({ articleId: articleVotes.articleId })
          .from(articleVotes)
          .where(eq(articleVotes.userUid, params.userUid)),
        db
          .select({ articleId: bookmarks.articleId })
          .from(bookmarks)
          .where(eq(bookmarks.userUid, params.userUid)),
        db
          .select({ articleId: articleReads.articleId })
          .from(articleReads)
          .where(eq(articleReads.userUid, params.userUid)),
      ]);
      userVoteIds = new Set(votesRows.map((r) => r.articleId));
      userBookmarkIds = new Set(bookmarkRows.map((r) => r.articleId));
      userReadIds = new Set(readRows.map((r) => r.articleId));
    }

    if (params.bookmarkedOnly) {
      if (!params.userUid || userBookmarkIds.size === 0) {
        return [];
      }
      conditions.push(inArray(articles.id, Array.from(userBookmarkIds)));
    }

    const orderClause =
      params.sort === 'votes'
        ? [desc(articles.votesCount), desc(articles.publishedAt)]
        : params.sort === 'discussed'
          ? [desc(articles.commentsCount), desc(articles.publishedAt)]
          : params.sort === 'quickest'
            ? [articles.readMinutes, desc(articles.publishedAt)]
            : [desc(articles.isBreaking), desc(articles.publishedAt)];

    const rows = await db
      .select()
      .from(articles)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(...orderClause)
      .limit(50);

    return rows.map((row) => ({
      ...row,
      aiTakeaways: row.aiTakeaways ?? [],
      publishedAt: row.publishedAt.toISOString(),
      hasVoted: userVoteIds.has(row.id),
      hasBookmarked: userBookmarkIds.has(row.id),
      hasRead: userReadIds.has(row.id),
    }));
  } catch (error) {
    console.error('Failed to query articles:', error);
    throw new Error('Unable to load news articles right now.', { cause: error });
  }
}

export async function getArticleById(articleId: number, userUid?: string): Promise<ArticleItem | null> {
  try {
    const [row] = await db.select().from(articles).where(eq(articles.id, articleId)).limit(1);
    if (!row) return null;

    let hasVoted = false;
    let hasBookmarked = false;
    let hasRead = false;

    if (userUid) {
      const [voteRow, bookmarkRow, readRow] = await Promise.all([
        db
          .select({ id: articleVotes.id })
          .from(articleVotes)
          .where(and(eq(articleVotes.articleId, articleId), eq(articleVotes.userUid, userUid)))
          .limit(1),
        db
          .select({ id: bookmarks.id })
          .from(bookmarks)
          .where(and(eq(bookmarks.articleId, articleId), eq(bookmarks.userUid, userUid)))
          .limit(1),
        db
          .select({ id: articleReads.id })
          .from(articleReads)
          .where(and(eq(articleReads.articleId, articleId), eq(articleReads.userUid, userUid)))
          .limit(1),
      ]);
      hasVoted = voteRow.length > 0;
      hasBookmarked = bookmarkRow.length > 0;
      hasRead = readRow.length > 0;
    }

    return {
      ...row,
      aiTakeaways: row.aiTakeaways ?? [],
      publishedAt: row.publishedAt.toISOString(),
      hasVoted,
      hasBookmarked,
      hasRead,
    };
  } catch (error) {
    console.error('Failed to fetch article:', error);
    throw new Error('Unable to load this story.', { cause: error });
  }
}

export async function toggleArticleVote(articleId: number, userUid: string) {
  try {
    const existing = await db
      .select({ id: articleVotes.id })
      .from(articleVotes)
      .where(and(eq(articleVotes.articleId, articleId), eq(articleVotes.userUid, userUid)))
      .limit(1);

    let hasVoted = false;

    if (existing.length > 0) {
      await db
        .delete(articleVotes)
        .where(and(eq(articleVotes.articleId, articleId), eq(articleVotes.userUid, userUid)));
      hasVoted = false;
    } else {
      await db
        .insert(articleVotes)
        .values({ articleId, userUid })
        .onConflictDoNothing();
      hasVoted = true;
    }

    const [agg] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articleVotes)
      .where(eq(articleVotes.articleId, articleId));

    const votesCount = agg?.count ?? 0;
    await db.update(articles).set({ votesCount }).where(eq(articles.id, articleId));

    const newBadges = hasVoted ? await evaluateAndGrantBadges(userUid) : [];
    return { articleId, hasVoted, votesCount, newBadges };
  } catch (error) {
    console.error('Failed to toggle vote:', error);
    throw new Error('Could not record your vote.', { cause: error });
  }
}

export async function toggleBookmark(articleId: number, userUid: string) {
  try {
    const existing = await db
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(and(eq(bookmarks.articleId, articleId), eq(bookmarks.userUid, userUid)))
      .limit(1);

    let hasBookmarked = false;

    if (existing.length > 0) {
      await db
        .delete(bookmarks)
        .where(and(eq(bookmarks.articleId, articleId), eq(bookmarks.userUid, userUid)));
      hasBookmarked = false;
    } else {
      await db
        .insert(bookmarks)
        .values({ articleId, userUid })
        .onConflictDoNothing();
      hasBookmarked = true;
    }

    const newBadges = hasBookmarked ? await evaluateAndGrantBadges(userUid) : [];
    return { articleId, hasBookmarked, newBadges };
  } catch (error) {
    console.error('Failed to toggle bookmark:', error);
    throw new Error('Could not update your saved list.', { cause: error });
  }
}

export async function recordArticleRead(articleId: number, userUid: string) {
  try {
    const [article] = await db
      .select({ id: articles.id, isBreaking: articles.isBreaking })
      .from(articles)
      .where(eq(articles.id, articleId))
      .limit(1);

    if (!article) {
      throw new Error('Article not found.');
    }

    const todayKey = toDateKey(new Date());
    const yesterdayKey = getYesterdayKey(todayKey);

    const insertedRead = await db
      .insert(articleReads)
      .values({ articleId, userUid, readDate: todayKey })
      .onConflictDoNothing()
      .returning();

    const [user] = await db.select().from(users).where(eq(users.uid, userUid)).limit(1);
    if (!user) {
      throw new Error('Reader account not found.');
    }

    let nextStreak = user.currentStreak;
    let nextLongest = user.longestStreak;
    let nextLastReadDate = user.lastReadDate;
    let nextReadCount = user.articlesReadCount;

    if (insertedRead.length > 0) {
      nextReadCount += 1;
    }

    if (user.lastReadDate !== todayKey) {
      if (user.lastReadDate === yesterdayKey) {
        nextStreak = user.currentStreak + 1;
      } else {
        nextStreak = 1;
      }
      nextLongest = Math.max(user.longestStreak, nextStreak);
      nextLastReadDate = todayKey;
    } else if (nextStreak === 0) {
      nextStreak = 1;
      nextLongest = Math.max(user.longestStreak, 1);
    }

    await db
      .update(users)
      .set({
        currentStreak: nextStreak,
        longestStreak: nextLongest,
        lastReadDate: nextLastReadDate,
        articlesReadCount: nextReadCount,
      })
      .where(eq(users.uid, userUid));

    const newBadges = await evaluateAndGrantBadges(userUid, {
      readBreaking: article.isBreaking,
    });

    const profile = await getUserProfile(userUid);
    return { profile, newBadges, alreadyRead: insertedRead.length === 0 };
  } catch (error) {
    console.error('Failed to record article read:', error);
    throw new Error('Could not update your reading streak.', { cause: error });
  }
}

export async function listComments(articleId: number): Promise<CommentItem[]> {
  try {
    const rows = await db
      .select()
      .from(comments)
      .where(eq(comments.articleId, articleId))
      .orderBy(desc(comments.createdAt))
      .limit(100);

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to list comments:', error);
    throw new Error('Unable to load comments.', { cause: error });
  }
}

export async function addComment(input: {
  articleId: number;
  userUid: string;
  authorName: string;
  authorPhoto?: string | null;
  content: string;
}) {
  try {
    const [created] = await db
      .insert(comments)
      .values({
        articleId: input.articleId,
        userUid: input.userUid,
        authorName: input.authorName,
        authorPhoto: input.authorPhoto ?? null,
        content: input.content.trim(),
      })
      .returning();

    const [agg] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(comments)
      .where(eq(comments.articleId, input.articleId));

    const commentsCount = agg?.count ?? 0;
    await db
      .update(articles)
      .set({ commentsCount })
      .where(eq(articles.id, input.articleId));

    const newBadges = await evaluateAndGrantBadges(input.userUid);

    return {
      comment: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
      commentsCount,
      newBadges,
    };
  } catch (error) {
    console.error('Failed to create comment:', error);
    throw new Error('Could not post your comment.', { cause: error });
  }
}

export async function deleteComment(commentId: number, userUid: string) {
  try {
    const [existing] = await db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), eq(comments.userUid, userUid)))
      .limit(1);

    if (!existing) {
      return null;
    }

    await db.delete(comments).where(eq(comments.id, commentId));

    const [agg] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(comments)
      .where(eq(comments.articleId, existing.articleId));

    const commentsCount = agg?.count ?? 0;
    await db
      .update(articles)
      .set({ commentsCount })
      .where(eq(articles.id, existing.articleId));

    return { commentId, articleId: existing.articleId, commentsCount };
  } catch (error) {
    console.error('Failed to delete comment:', error);
    throw new Error('Could not delete comment.', { cause: error });
  }
}

export async function createArticle(input: {
  title: string;
  deck: string;
  body: string;
  aiSummary: string;
  aiTakeaways: string[];
  aiWhyItMatters: string;
  readingLevel: string;
  category: string;
  authorName: string;
  authorRole?: string;
  imageUrl?: string | null;
  imageCaption?: string | null;
  readMinutes: number;
  isBreaking: boolean;
}) {
  try {
    const baseSlug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 64);
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    const [created] = await db
      .insert(articles)
      .values({
        slug,
        title: input.title,
        deck: input.deck,
        body: input.body,
        aiSummary: input.aiSummary,
        aiTakeaways: input.aiTakeaways,
        aiWhyItMatters: input.aiWhyItMatters,
        readingLevel: input.readingLevel,
        category: input.category,
        authorName: input.authorName,
        authorRole: input.authorRole ?? 'Community Desk Contributor',
        imageUrl: input.imageUrl ?? null,
        imageCaption: input.imageCaption ?? null,
        readMinutes: input.readMinutes,
        isBreaking: input.isBreaking,
        isFeatured: false,
      })
      .returning();

    let alert: BreakingAlertItem | null = null;
    if (input.isBreaking) {
      const [createdAlert] = await db
        .insert(breakingAlerts)
        .values({
          articleId: created.id,
          headline: created.title,
          summary: created.aiSummary,
          category: created.category,
        })
        .returning();
      alert = {
        ...createdAlert,
        createdAt: createdAlert.createdAt.toISOString(),
      };
    }

    return {
      article: {
        ...created,
        aiTakeaways: created.aiTakeaways ?? [],
        publishedAt: created.publishedAt.toISOString(),
        hasVoted: false,
        hasBookmarked: false,
        hasRead: false,
      } satisfies ArticleItem,
      alert,
    };
  } catch (error) {
    console.error('Failed to publish article:', error);
    throw new Error('Could not publish the story.', { cause: error });
  }
}

export async function listBreakingAlerts(): Promise<BreakingAlertItem[]> {
  try {
    const rows = await db
      .select()
      .from(breakingAlerts)
      .orderBy(desc(breakingAlerts.createdAt))
      .limit(12);

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to load breaking alerts:', error);
    throw new Error('Unable to load breaking alerts.', { cause: error });
  }
}
