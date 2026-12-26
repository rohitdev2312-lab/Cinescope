import mongoose from "mongoose";
import { Movie } from "./models/catalog.ts";
import { DatabaseUnavailableError } from "./connection.ts";
import type { MovieDetail, TmdbMovie } from "../tmdb.ts";

export interface MovieRepository {
  saveSummaries(movies: TmdbMovie[]): Promise<void>;
  saveDetails(movie: MovieDetail): Promise<void>;
}

export class MongoMovieRepository implements MovieRepository {
  async saveSummaries(movies: TmdbMovie[]): Promise<void> {
    if (movies.length === 0) return;
    this.assertConnected();

    await Movie.bulkWrite(movies.map((movie) => ({
      updateOne: {
        filter: { tmdbId: Number(movie.id) },
        update: {
          $set: {
            title: movie.title,
            originalTitle: movie.originalTitle,
            overview: movie.overview,
            releaseDate: movie.releaseDate,
            originalLanguage: movie.originalLanguage,
            genres: movie.genres,
            posterUrl: movie.posterUrl,
            backdropUrl: movie.backdropUrl,
            tmdbVoteAverage: movie.tmdbVoteAverage,
            tmdbVoteCount: movie.tmdbVoteCount,
            popularity: movie.popularity,
            metadataSource: "TMDB",
            lastSyncedAt: new Date(),
          },
        },
        upsert: true,
      },
    })), { ordered: false });
  }

  async saveDetails(movie: MovieDetail): Promise<void> {
    this.assertConnected();
    await Movie.updateOne(
      { tmdbId: Number(movie.id) },
      {
        $set: {
          title: movie.title,
          originalTitle: movie.originalTitle,
          overview: movie.overview,
          releaseDate: movie.releaseDate,
          runtime: movie.runtime,
          genres: movie.genres,
          originalLanguage: movie.originalLanguage,
          spokenLanguages: movie.spokenLanguages.map((language) => language.code),
          posterUrl: movie.posterUrl,
          backdropUrl: movie.backdropUrl,
          director: movie.credits.director ?? "",
          cast: movie.credits.cast.map((person) => person.name),
          productionCompanies: movie.productionCompanies,
          productionCountries: movie.productionCountries.map((country) => country.name),
          trailerUrl: movie.trailerUrl,
          releaseDates: movie.releaseDates.map((release) => ({
            region: release.country,
            date: release.date,
            type: release.type,
            source: release.source,
            sourceUrl: release.sourceUrl,
          })),
          streamingProviders: movie.watchProviders.flatMap((availability) => [
            ...availability.flatrate.map((name) => ({
              name,
              region: availability.country,
              availability: "subscription",
              link: availability.link,
              source: "JustWatch",
            })),
            ...availability.rent.map((name) => ({
              name,
              region: availability.country,
              availability: "rent",
              link: availability.link,
              source: "JustWatch",
            })),
            ...availability.buy.map((name) => ({
              name,
              region: availability.country,
              availability: "buy",
              link: availability.link,
              source: "JustWatch",
            })),
          ]),
          tmdbVoteAverage: movie.tmdbVoteAverage,
          tmdbVoteCount: movie.tmdbVoteCount,
          popularity: movie.popularity,
          metadataSource: "TMDB",
          lastSyncedAt: new Date(),
        },
      },
      { upsert: true, runValidators: true },
    );
  }

  private assertConnected(): void {
    if (mongoose.connection.readyState !== 1) throw new DatabaseUnavailableError();
  }
}
