import mongoose from "mongoose";
import { DatabaseUnavailableError } from "../database/connection.ts";
import {
  Expectation,
  Movie,
  Rating,
  ReleaseReminder,
} from "../database/models/index.ts";
import type {
  ExpectationInput,
  ExpectationLeaderboardRecord,
  ExpectationSummary,
  ReleaseReminderRecord,
  UpcomingMovieRecord,
  UpcomingPage,
  UpcomingRepository,
} from "./repository.ts";
import {
  ReminderDatePassedError,
  ExpectationClosedError,
  ReleaseDateUnavailableError,
  UpcomingMovieNotFoundError,
} from "./repository.ts";

const pageSize = 20;
type Prediction = "hit" | "average" | "flop";

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function mongoId(value: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(value);
}

function movieRecord(movie: {
  tmdbId: number;
  title: string;
  overview?: string;
  releaseDate?: string | null;
  originalLanguage?: string;
  genres?: string[];
  posterUrl?: string | null;
  backdropUrl?: string | null;
  popularity?: number;
}): UpcomingMovieRecord {
  return {
    id: movie.tmdbId,
    title: movie.title,
    overview: movie.overview ?? "",
    releaseDate: movie.releaseDate ?? null,
    originalLanguage: movie.originalLanguage ?? "",
    genres: movie.genres ?? [],
    posterUrl: movie.posterUrl ?? null,
    backdropUrl: movie.backdropUrl ?? null,
    popularity: movie.popularity ?? 0,
  };
}

function reminderRecord(reminder: {
  movieId: { tmdbId: number; title: string; posterUrl?: string | null } | mongoose.Types.ObjectId;
  releaseDate: string;
  releaseDateSource: "TMDB" | "official";
  releaseDateSourceUrl: string;
  leadDays: number;
  remindAt: Date;
  enabled: boolean;
}): ReleaseReminderRecord {
  if (!("tmdbId" in reminder.movieId)) {
    throw new Error("Release reminder movie was not populated.");
  }
  return {
    movieId: reminder.movieId.tmdbId,
    title: reminder.movieId.title,
    posterUrl: reminder.movieId.posterUrl ?? null,
    releaseDate: reminder.releaseDate,
    releaseDateSource: reminder.releaseDateSource,
    releaseDateSourceUrl: reminder.releaseDateSourceUrl,
    leadDays: reminder.leadDays,
    remindAt: reminder.remindAt.toISOString(),
    enabled: reminder.enabled,
  };
}

export class MongoUpcomingRepository implements UpcomingRepository {
  async listRecentlyAdded(input: {
    page: number;
    region?: string;
    originalLanguage?: string;
  }): Promise<UpcomingPage> {
    this.assertConnected();
    const today = new Date().toISOString().slice(0, 10);
    const filter: Record<string, unknown> = {
      releaseDate: { $gte: today },
    };
    if (input.originalLanguage) filter.originalLanguage = input.originalLanguage;
    if (input.region) {
      filter.releaseDates = {
        $elemMatch: { region: input.region, date: { $gte: today } },
      };
    }

    const [totalResults, movies] = await Promise.all([
      Movie.countDocuments(filter),
      Movie.find(filter)
        .sort({ createdAt: -1, popularity: -1 })
        .skip((input.page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
    ]);

    return {
      page: input.page,
      totalPages: Math.ceil(totalResults / pageSize),
      totalResults,
      results: movies.map(movieRecord),
    };
  }

  async getExpectationSummary(movieId: number, userId?: string): Promise<ExpectationSummary> {
    this.assertConnected();
    const movie = await this.findMovie(movieId);
    const [groups, ownExpectation, actualRatings] = await Promise.all([
      Expectation.aggregate([
        { $match: { movieId: movie._id } },
        {
          $group: {
            _id: null,
            expectedRating: { $avg: "$expectedRating" },
            excitementScore: { $avg: "$excitementScore" },
            count: { $sum: 1 },
            hit: { $sum: { $cond: [{ $eq: ["$prediction", "hit"] }, 1, 0] } },
            average: { $sum: { $cond: [{ $eq: ["$prediction", "average"] }, 1, 0] } },
            flop: { $sum: { $cond: [{ $eq: ["$prediction", "flop"] }, 1, 0] } },
          },
        },
      ]),
      userId ? Expectation.findOne({ movieId: movie._id, userId }).lean() : null,
      movie.releaseDate && movie.releaseDate < new Date().toISOString().slice(0, 10)
        ? Rating.aggregate([
          { $match: { movieId: movie._id } },
          { $group: { _id: null, average: { $avg: "$value" }, count: { $sum: 1 } } },
        ])
        : Promise.resolve([]),
    ]);
    const group = groups[0];
    const actual = actualRatings[0];
    return {
      expectedRating: group ? Math.round(group.expectedRating * 100) / 100 : null,
      excitementScore: group?.excitementScore == null
        ? null
        : Math.round(group.excitementScore * 100) / 100,
      count: group?.count ?? 0,
      predictions: {
        hit: group?.hit ?? 0,
        average: group?.average ?? 0,
        flop: group?.flop ?? 0,
      },
      actualRating: actual ? Math.round(actual.average * 100) / 100 : null,
      actualVoteCount: actual?.count ?? 0,
      myExpectation: ownExpectation
        ? {
          expectedRating: ownExpectation.expectedRating,
          excitementScore: ownExpectation.excitementScore ?? 0,
          prediction: ownExpectation.prediction,
        }
        : null,
    };
  }

  async setExpectation(userId: string, movieId: number, input: ExpectationInput): Promise<ExpectationSummary> {
    this.assertConnected();
    const movie = await this.findMovie(movieId);
    if (movie.releaseDate && movie.releaseDate < new Date().toISOString().slice(0, 10)) {
      throw new ExpectationClosedError();
    }
    try {
      await Expectation.findOneAndUpdate(
        { movieId: movie._id, userId },
        { $set: { ...input, actualRatingAtRelease: null } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      await Expectation.findOneAndUpdate(
        { movieId: movie._id, userId },
        { $set: input },
        { new: true, runValidators: true },
      );
    }
    return this.getExpectationSummary(movieId, userId);
  }

  async removeExpectation(userId: string, movieId: number): Promise<boolean> {
    this.assertConnected();
    const movie = await this.findMovie(movieId);
    const result = await Expectation.deleteOne({ movieId: movie._id, userId });
    return result.deletedCount > 0;
  }

  async listMyExpectations(userId: string) {
    this.assertConnected();
    const expectations = await Expectation.find({ userId: mongoId(userId) })
      .sort({ updatedAt: -1 })
      .lean();
    const movies = await Movie.find({ _id: { $in: expectations.map((item) => item.movieId) } })
      .lean();
    const moviesById = new Map(movies.map((movie) => [movie._id.toString(), movie]));
    return expectations.flatMap((expectation) => {
      const movie = moviesById.get(expectation.movieId.toString());
      return movie ? [{
        movieId: movie.tmdbId,
        title: movie.title,
        posterUrl: movie.posterUrl ?? null,
        releaseDate: movie.releaseDate ?? null,
        expectedRating: expectation.expectedRating,
        excitementScore: expectation.excitementScore ?? 0,
        prediction: expectation.prediction,
      }] : [];
    });
  }

  async listExpectationLeaderboard(sort: "anticipated" | "expected-rating"): Promise<ExpectationLeaderboardRecord[]> {
    this.assertConnected();
    const today = new Date().toISOString().slice(0, 10);
    const grouped = await Expectation.aggregate([
      { $group: {
        _id: "$movieId",
        expectedRating: { $avg: "$expectedRating" },
        excitementScore: { $avg: "$excitementScore" },
        count: { $sum: 1 },
        hit: { $sum: { $cond: [{ $eq: ["$prediction", "hit"] }, 1, 0] } },
        average: { $sum: { $cond: [{ $eq: ["$prediction", "average"] }, 1, 0] } },
        flop: { $sum: { $cond: [{ $eq: ["$prediction", "flop"] }, 1, 0] } },
      } },
      { $lookup: { from: "movies", localField: "_id", foreignField: "_id", as: "movie" } },
      { $unwind: "$movie" },
      { $match: { "movie.releaseDate": { $gte: today } } },
      { $sort: sort === "anticipated"
        ? { excitementScore: -1, count: -1, expectedRating: -1 }
        : { expectedRating: -1, count: -1, excitementScore: -1 } },
      { $limit: 50 },
    ]);

    return grouped.map((item) => {
      const prediction: Prediction = item.hit >= item.average && item.hit >= item.flop
        ? "hit"
        : item.average >= item.flop ? "average" : "flop";
      return {
        movieId: item.movie.tmdbId,
        title: item.movie.title,
        posterUrl: item.movie.posterUrl ?? null,
        releaseDate: item.movie.releaseDate ?? null,
        expectedRating: Math.round(item.expectedRating * 100) / 100,
        excitementScore: Math.round(item.excitementScore * 100) / 100,
        count: item.count,
        prediction,
      };
    });
  }

  async listMyReminders(userId: string): Promise<ReleaseReminderRecord[]> {
    this.assertConnected();
    const reminders = await ReleaseReminder.find({ userId: mongoId(userId) })
      .sort({ remindAt: 1 })
      .populate("movieId", "tmdbId title posterUrl")
      .lean();
    return reminders.map(reminderRecord);
  }

  async setReminder(userId: string, movieId: number, leadDays: number, region?: string): Promise<ReleaseReminderRecord> {
    this.assertConnected();
    const movie = await this.findMovie(movieId);
    const regionalDate = region
      ? movie.releaseDates.find((item: { region: string; date: string; source: string }) =>
        item.region === region && item.date.slice(0, 10) >= new Date().toISOString().slice(0, 10))
      : undefined;
    const confirmedDate = region ? regionalDate?.date : movie.releaseDate;
    if (!confirmedDate) throw new ReleaseDateUnavailableError();
    const releaseDate = confirmedDate.slice(0, 10);
    const releaseAt = new Date(`${releaseDate}T09:00:00.000Z`);
    const remindAt = new Date(releaseAt.getTime() - leadDays * 86_400_000);
    if (remindAt <= new Date()) throw new ReminderDatePassedError();

    const releaseDateSource = regionalDate?.source === "official" ? "official" : "TMDB";
    const releaseDateSourceUrl = regionalDate?.sourceUrl ?? `https://www.themoviedb.org/movie/${movie.tmdbId}`;
    try {
      await ReleaseReminder.findOneAndUpdate(
        { userId, movieId: movie._id },
        { $set: { releaseDate, releaseDateSource, releaseDateSourceUrl, leadDays, remindAt, enabled: true } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      await ReleaseReminder.findOneAndUpdate(
        { userId, movieId: movie._id },
        { $set: { releaseDate, releaseDateSource, releaseDateSourceUrl, leadDays, remindAt, enabled: true } },
        { new: true, runValidators: true },
      );
    }
    const saved = await ReleaseReminder.findOne({ userId, movieId: movie._id })
      .populate("movieId", "tmdbId title posterUrl")
      .lean();
    if (!saved) throw new Error("Release reminder was not saved.");
    return reminderRecord(saved);
  }

  async removeReminder(userId: string, movieId: number): Promise<boolean> {
    this.assertConnected();
    const movie = await this.findMovie(movieId);
    const result = await ReleaseReminder.deleteOne({ userId, movieId: movie._id });
    return result.deletedCount > 0;
  }

  private async findMovie(tmdbId: number) {
    const movie = await Movie.findOne({ tmdbId });
    if (!movie) throw new UpcomingMovieNotFoundError();
    return movie;
  }

  private assertConnected(): void {
    if (mongoose.connection.readyState !== 1) throw new DatabaseUnavailableError();
  }
}
